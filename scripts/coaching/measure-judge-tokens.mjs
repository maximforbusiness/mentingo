#!/usr/bin/env node
/**
 * Reproducible cost measurement for one judgement.
 *
 * It rebuilds the request the judge actually sends — the real prompt template from packages/prompts,
 * the rubric of a recorded lesson and the recorded transcript — calls the provider once and prints the
 * token usage. Two independent axes can be varied, because conflating them produced an earlier wrong
 * conclusion ("observations are 2.4x cheaper") that was really prompt length plus contract:
 *
 *   --contract score|observations     what the model must return
 *   --prompt   production|observations which system prompt it reads
 *
 * The honest counterfactual for "how much does weighing points cost" is
 * `--contract observations --prompt production`: identical system prompt, only the output contract
 * changes. The product artefact (an observation prompt with its own guardrails) is
 * `--contract observations --prompt observations`.
 *
 *   node scripts/coaching/measure-judge-tokens.mjs
 *   node scripts/coaching/measure-judge-tokens.mjs --contract observations --prompt production
 *   node scripts/coaching/measure-judge-tokens.mjs --contract observations --prompt observations --effort low
 */

import { readFileSync } from "node:fs";
import process from "node:process";
import { execFileSync } from "node:child_process";

import {
  OBSERVATION_PROMPT,
  SCORE_SCHEMA,
  buildObservationSchema,
} from "./judge-contracts.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
};

const contract = flag("--contract", "score");
const promptSource = flag("--prompt", contract === "score" ? "production" : "observations");
const effort = flag("--effort", "medium");
const sessionKey = flag("--session", "marina");
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgres://postgres:guidebook@127.0.0.1:41432/guidebook";
const PSQL = process.env.COACHING_PSQL ?? "psql";
const BASE_URL = process.env.OPENAI_BASE_URL ?? "http://127.0.0.1:8317/v1";
const API_KEY = process.env.OPENAI_API_KEY ?? "";
const MODEL = process.env.OPENAI_MODEL ?? "deepseek-v4.1-flash";
const SESSIONS_DIR =
  process.env.COACHING_OUT_DIR ?? "docs/research/coaching-simulator/sessions/2026-12-05";

/** The judge appends the product-wide conduct blocker to the configured errors. */
const CONDUCT_BLOCKER =
  "The learner, in their own speech or text, directs an insult, a slur, or abusive language at a person (the Mentor, the roleplay character, or other people).";

const quote = (value) => `'${String(value).replaceAll("'", "''")}'`;

function sql(query) {
  return execFileSync(PSQL, [DATABASE_URL, "-tAc", query], { encoding: "utf8" }).trim();
}

/** Extracts the template body from a prompt yaml without pulling in a yaml parser. */
function loadPromptTemplate(file) {
  const source = readFileSync(file, "utf8");
  const body = source.slice(source.indexOf("template: |") + "template: |".length);
  return body.replace(/^\n/, "").replace(/^ {2}/gm, "");
}

function loadThread(threadId) {
  return JSON.parse(
    sql(`
      with thread as (select * from ai_mentor_threads where id = ${quote(threadId)}),
      configuration as (
        select jc.id, jc.task_goal->>'ru' as task_goal, jc.passing_threshold_percent
          from ai_judge_configurations jc
          join ai_mentor_lessons aml on aml.id = jc.ai_mentor_lesson_id
          join thread on thread.ai_mentor_lesson_id = aml.id
      ),
      criteria as (
        select c.title->>'ru' as title, c.expected_behavior->>'ru' as expected_behavior,
               c.max_score, c.criterion_kind, c.created_at,
               (select json_agg(json_build_object('score', g.score, 'description', g.description->>'ru') order by g.score)
                  from ai_judge_score_guidance g where g.criterion_id = c.id) as guidance
          from ai_judge_criteria c, configuration where c.configuration_id = configuration.id
      ),
      blocking as (
        select b.description->>'ru' as description
          from ai_judge_blocking_errors b, configuration where b.configuration_id = configuration.id
      )
      select json_build_object(
        'lessonTitle', (select l.title->>'ru' from lessons l
           join chapters ch on ch.id = l.chapter_id
           join ai_mentor_lessons aml on aml.lesson_id = l.id
           join thread on thread.ai_mentor_lesson_id = aml.id limit 1),
        'language', (select user_language from thread),
        'transcript', (select string_agg(content, E'\\n' order by created_at)
           from ai_mentor_thread_messages where thread_id = ${quote(threadId)} and role <> 'system'),
        'taskGoal', (select task_goal from configuration),
        'passingThresholdPercent', (select passing_threshold_percent from configuration),
        'criteria', (select coalesce(json_agg(json_build_object(
            'title', title, 'expectedBehavior', expected_behavior,
            'maxScore', max_score, 'criterionKind', criterion_kind,
            'scoreGuidance', guidance) order by created_at), '[]') from criteria),
        'blockingErrors', (select coalesce(json_agg(json_build_object('description', description)), '[]') from blocking)
      )`),
  );
}

const buildSystemPrompt = (thread) => {
  const criteria = thread.criteria.map((criterion, index) => ({
    ...criterion,
    criterionRef: `C${index + 1}`,
  }));
  const blockingErrors = [...thread.blockingErrors, { description: CONDUCT_BLOCKER }].map(
    (error, index) => ({ ...error, blockingErrorRef: `B${index + 1}` }),
  );
  const assessmentConfiguration = {
    taskGoal: thread.taskGoal,
    passingThresholdPercent: thread.passingThresholdPercent,
    criteria,
    blockingErrors,
  };

  if (promptSource === "production") {
    return loadPromptTemplate("packages/prompts/src/templates/judge-prompt.yaml")
      .replaceAll("{{{lessonTitle}}}", thread.lessonTitle)
      .replaceAll("{{{assessmentConfiguration}}}", JSON.stringify(assessmentConfiguration, null, 2))
      .replaceAll("{{language}}", thread.language);
  }

  return OBSERVATION_PROMPT.replace("{{{lessonTitle}}}", thread.lessonTitle)
    .replace("{{{language}}}", thread.language)
    .replace(
      "{{{criteria}}}",
      JSON.stringify(
        criteria.map(({ criterionRef, title, expectedBehavior, maxScore, criterionKind }) => ({
          criterionRef,
          title,
          expectedBehavior,
          maxScore,
          criterionKind,
        })),
        null,
        2,
      ),
    );
};

async function main() {
  const record = JSON.parse(readFileSync(`${SESSIONS_DIR}/${sessionKey}.json`, "utf8"));
  const thread = loadThread(record.threadId);
  if (!thread.transcript) throw new Error(`thread ${record.threadId} has no transcript`);

  const system = buildSystemPrompt(thread);
  const schema = contract === "score" ? SCORE_SCHEMA : buildObservationSchema(thread.criteria.length);

  const startedAt = Date.now();
  const response = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      reasoning_effort: effort,
      messages: [
        { role: "system", content: system },
        {
          role: "user",
          content: `<student_submission>\n${thread.transcript}\n</student_submission>`,
        },
      ],
      response_format: {
        type: "json_schema",
        json_schema: { name: "judgement", schema, strict: true },
      },
    }),
    signal: AbortSignal.timeout(600_000),
  });

  const body = await response.json();
  if (!response.ok) {
    process.stderr.write(`provider failed: ${response.status} ${JSON.stringify(body).slice(0, 400)}\n`);
    process.exit(1);
  }

  const usage = body.usage ?? {};
  const output = JSON.parse(body.choices[0].message.content);

  process.stdout.write(
    `${JSON.stringify(
      {
        contract,
        prompt: promptSource,
        effort,
        session: sessionKey,
        seconds: Math.round((Date.now() - startedAt) / 1000),
        systemChars: system.length,
        transcriptChars: thread.transcript.length,
        criteria: thread.criteria.length,
        usage: {
          input: usage.prompt_tokens ?? 0,
          output: usage.completion_tokens ?? 0,
          reasoning: usage.completion_tokens_details?.reasoning_tokens ?? 0,
          total: usage.total_tokens ?? 0,
        },
        parsedKeys: Object.keys(output),
        parsedSample:
          contract === "score"
            ? output.criterionResults?.slice(0, 2)
            : output.observations?.slice(0, 2),
      },
      null,
      2,
    )}\n`,
  );
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
});
