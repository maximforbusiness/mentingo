/**
 * Shared harness for the judge measurements.
 *
 * Every measurement so far rebuilt the same things by hand: the judge request (lesson, rubric and
 * transcript straight from the database), the output contract, and the agreement maths. Keeping one
 * copy here means a comparison between judge models differs only in the model name.
 *
 * Nothing here is wired into the app. The product path is `AiJudgeService`; this harness exists to
 * compare models, contracts and prompts outside it.
 */

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

import {
  OBSERVATION_PROMPT,
  OBSERVATION_STATUSES,
  SCORE_SCHEMA,
  buildObservationSchema,
} from "./judge-contracts.mjs";

export const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgres://postgres:guidebook@127.0.0.1:41432/guidebook";
export const PSQL = process.env.COACHING_PSQL ?? "psql";
export const BASE_URL = process.env.OPENAI_BASE_URL ?? "http://127.0.0.1:8317/v1";
export const API_KEY = process.env.OPENAI_API_KEY ?? "";

/** The judge appends the product-wide conduct blocker to the configured errors. */
export const CONDUCT_BLOCKER =
  "The learner, in their own speech or text, directs an insult, a slur, or abusive language at a person (the Mentor, the roleplay character, or other people).";

export const quote = (value) => `'${String(value).replaceAll("'", "''")}'`;

export function sql(query) {
  return execFileSync(PSQL, [DATABASE_URL, "-tAc", query], { encoding: "utf8" }).trim();
}

/** Extracts a prompt template body from yaml without pulling in a yaml parser. */
export function loadPromptTemplate(file) {
  const source = readFileSync(file, "utf8");
  const body = source.slice(source.indexOf("template: |") + "template: |".length);
  return body.replace(/^\n/, "").replace(/^ {2}/gm, "");
}

export function loadThread(threadId) {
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

/**
 * Loads a candidate rubric file and shapes it like the database rubric, so a rewrite can be measured before
 * anything is migrated. Observables have no score: every criterion is one observed/not-observed statement.
 */
export function loadRubricFile(file) {
  const rubric = JSON.parse(readFileSync(file, "utf8"));
  return {
    rubric,
    criteria: rubric.criteria.map((criterion) => ({
      title: criterion.title,
      expectedBehavior: criterion.observable,
      maxScore: 1,
      criterionKind: "binary",
      criterionRef: criterion.ref,
      mandatory: criterion.mandatory === true,
      scoreGuidance: null,
    })),
  };
}

export function withRefs(criteria) {
  return criteria.map((criterion, index) => ({ ...criterion, criterionRef: `C${index + 1}` }));
}

/**
 * Builds the system prompt for a contract. `production` reuses the shipped scoring template so that a
 * contract comparison is not secretly a prompt comparison.
 */
export function buildSystemPrompt(thread, { contract, promptSource }) {
  const criteria = withRefs(thread.criteria);

  if (promptSource === "production") {
    const blockingErrors = [...thread.blockingErrors, { description: CONDUCT_BLOCKER }].map(
      (error, index) => ({ ...error, blockingErrorRef: `B${index + 1}` }),
    );

    return loadPromptTemplate("packages/prompts/src/templates/judge-prompt.yaml")
      .replaceAll("{{{lessonTitle}}}", thread.lessonTitle)
      .replaceAll(
        "{{{assessmentConfiguration}}}",
        JSON.stringify(
          {
            taskGoal: thread.taskGoal,
            passingThresholdPercent: thread.passingThresholdPercent,
            criteria,
            blockingErrors,
          },
          null,
          2,
        ),
      )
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
}

export const schemaFor = (contract, criteriaCount) =>
  contract === "score" ? SCORE_SCHEMA : buildObservationSchema(criteriaCount);

/**
 * One judgement. Retries cover provider hiccups (the proxy occasionally drops a connection), not bad
 * answers: a malformed answer is returned as is so the caller can count it.
 */
export async function requestJudge({
  model,
  system,
  thread,
  contract,
  effort = "medium",
  attempts = 3,
  timeoutMs = 600_000,
}) {
  const startedAt = Date.now();
  let lastError;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(`${BASE_URL}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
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
            json_schema: {
              name: "judgement",
              schema: schemaFor(contract, thread.criteria.length),
              strict: true,
            },
          },
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      const body = await response.json();
      if (!response.ok) {
        const message = JSON.stringify(body?.error ?? body).slice(0, 300);
        if (response.status === 402 || /insufficient balance/i.test(message)) {
          const error = new Error(`provider refused: ${message}`);
          error.fatal = true;
          throw error;
        }
        throw new Error(`provider ${response.status}: ${message}`);
      }

      // A model that answers with prose or XML instead of JSON is a broken judge, not a flaky connection:
      // retrying it three times only multiplies the bill.
      let parsed;
      let parseError = null;
      try {
        parsed = JSON.parse(body.choices[0].message.content);
      } catch (error) {
        parsed = null;
        parseError = `ответ не JSON: ${body.choices[0].message.content.slice(0, 80)}`;
      }

      const usage = body.usage ?? {};

      return {
        model,
        parsed,
        parseError,
        seconds: Math.round((Date.now() - startedAt) / 1000),
        usage: {
          input: usage.prompt_tokens ?? 0,
          output: usage.completion_tokens ?? 0,
          reasoning: usage.completion_tokens_details?.reasoning_tokens ?? 0,
          total: usage.total_tokens ?? 0,
          // The proxy reports the price of the request itself: `list_cost` is what the call would cost at
          // list price, `billing_source` says whose money paid for it (a subscription allowance or the
          // account balance). Guessing a tariff by hand was both wrong and unnecessary.
          cost: usage.opencode?.list_cost ?? null,
          allowance: usage.opencode?.allowance ?? null,
          billingSource: usage.opencode?.billing_source ?? null,
        },
      };
    } catch (error) {
      if (error.fatal) throw error;
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 2_000 * attempt));
    }
  }

  throw lastError;
}

const criterionRefs = (criteria) => criteria.map((_criterion, index) => `C${index + 1}`);

/**
 * Mirrors `evaluateAiJudgeResult` from the API: an answer that breaks the contract must be rejected here
 * exactly as the product would reject it, otherwise a malformed answer would enter the agreement maths as
 * just another category and the kappa would look healthy.
 */
export function evaluateScoreAnswer(parsed, thread) {
  const expectedRefs = criterionRefs(thread.criteria);
  const results = Array.isArray(parsed?.criterionResults) ? parsed.criterionResults : null;
  if (!results) return { ok: false, reason: "нет criterionResults" };
  if (results.length !== expectedRefs.length)
    return {
      ok: false,
      reason: `критериев ${results.length} вместо ${expectedRefs.length}`,
    };

  const seen = new Set();
  const scores = new Map();

  for (const result of results) {
    const index = expectedRefs.indexOf(result?.criterionRef);
    if (index < 0) return { ok: false, reason: `неизвестная ссылка ${result?.criterionRef}` };
    if (seen.has(result.criterionRef)) return { ok: false, reason: `дубль ${result.criterionRef}` };
    seen.add(result.criterionRef);

    const configured = thread.criteria[index];
    if (!Number.isInteger(result.awardedScore))
      return { ok: false, reason: `нецелый балл у ${result.criterionRef}` };

    const isBinary = configured.criterionKind === "binary";
    if (isBinary && configured.maxScore !== 1)
      return {
        ok: false,
        reason: `binary-критерий ${result.criterionRef} с maxScore ${configured.maxScore}`,
      };
    if (isBinary && result.awardedScore > 1)
      return {
        ok: false,
        reason: `binary-критерий ${result.criterionRef} получил ${result.awardedScore}`,
      };
    if (result.awardedScore < 0 || result.awardedScore > configured.maxScore)
      return {
        ok: false,
        reason: `балл ${result.awardedScore} вне диапазона у ${result.criterionRef}`,
      };

    scores.set(result.criterionRef, result.awardedScore);
  }

  if (seen.size !== expectedRefs.length) return { ok: false, reason: "неполный набор критериев" };

  const blockingErrors = Array.isArray(parsed?.triggeredBlockingErrors)
    ? parsed.triggeredBlockingErrors
    : [];
  // The API rejects a blocking reference it does not know, and the product appends one conduct blocker to
  // the configured errors, so B1..B(n+1) is the whole allowed set.
  const knownBlockingRefs = new Set(
    Array.from({ length: thread.blockingErrors.length + 1 }, (_unused, index) => `B${index + 1}`),
  );
  const blockingRefs = new Set();
  for (const blockingError of blockingErrors) {
    const ref = blockingError?.blockingErrorRef;
    if (!knownBlockingRefs.has(ref)) return { ok: false, reason: `неизвестная блокировка ${ref}` };
    if (blockingRefs.has(ref)) return { ok: false, reason: `дубль блокировки ${ref}` };
    blockingRefs.add(ref);
  }

  const score = [...scores.values()].reduce((sum, value) => sum + value, 0);
  const maxScore = thread.criteria.reduce((sum, criterion) => sum + criterion.maxScore, 0);
  const minScore = Math.ceil((maxScore * thread.passingThresholdPercent) / 100);
  const failedMandatory = thread.criteria.filter(
    (criterion, index) =>
      criterion.criterionKind === "binary" && scores.get(`C${index + 1}`) < criterion.maxScore,
  );

  return {
    ok: true,
    criterionScores: expectedRefs.map((ref) => ({
      criterionRef: ref,
      awardedScore: scores.get(ref),
      feedback: results.find((item) => item.criterionRef === ref)?.learnerSafeFeedback ?? "",
    })),
    score,
    maxScore,
    minScore,
    passed: score >= minScore && blockingErrors.length === 0 && failedMandatory.length === 0,
    failedMandatoryCount: failedMandatory.length,
    blockingCount: blockingErrors.length,
  };
}

export function evaluateObservationAnswer(parsed, thread) {
  const expectedRefs = criterionRefs(thread.criteria);
  const observations = Array.isArray(parsed?.observations) ? parsed.observations : null;
  if (!observations) return { ok: false, reason: "нет observations" };
  if (observations.length !== expectedRefs.length)
    return {
      ok: false,
      reason: `наблюдений ${observations.length} вместо ${expectedRefs.length}`,
    };

  const seen = new Map();
  for (const observation of observations) {
    const ref = observation?.criterionRef;
    if (!expectedRefs.includes(ref)) return { ok: false, reason: `неизвестная ссылка ${ref}` };
    if (seen.has(ref)) return { ok: false, reason: `дубль ${ref}` };
    if (!OBSERVATION_STATUSES.includes(observation?.status))
      return { ok: false, reason: `неизвестный статус ${observation?.status} у ${ref}` };
    if (typeof observation?.evidence !== "string" || !observation.evidence.trim())
      return { ok: false, reason: `пустая улика у ${ref}` };
    seen.set(ref, observation.status);
  }

  if (seen.size !== expectedRefs.length) return { ok: false, reason: "неполный набор критериев" };

  return {
    ok: true,
    statuses: expectedRefs.map((ref) => ({
      criterionRef: ref,
      status: seen.get(ref),
      evidence: observations.find((item) => item.criterionRef === ref)?.evidence ?? "",
    })),
  };
}

/** Fleiss' kappa over criteria as subjects and runs as raters. */
export function fleissKappa(subjects, categories) {
  const [firstSubject] = subjects;
  if (!firstSubject) return null;

  const ratersPerSubject = firstSubject.scores.length;
  if (ratersPerSubject < 2) return null;
  if (subjects.some((subject) => subject.scores.length !== ratersPerSubject)) return null;
  // Statuses are strings; only numeric scales can produce a non-finite value, so the check is conditional.
  const numeric = categories.every((category) => typeof category === "number");
  if (
    numeric &&
    subjects.some((subject) => subject.scores.some((score) => !Number.isFinite(score)))
  )
    return null;
  const totalRated = subjects.length * ratersPerSubject;
  const categoryTotals = new Map(categories.map((category) => [category, 0]));

  for (const subject of subjects) {
    for (const score of subject.scores) {
      categoryTotals.set(score, (categoryTotals.get(score) ?? 0) + 1);
    }
  }

  const proportionalAgreement =
    subjects.reduce((sum, subject) => {
      const counts = new Map();
      for (const score of subject.scores) counts.set(score, (counts.get(score) ?? 0) + 1);

      const squares = [...counts.values()].reduce(
        (accumulator, count) => accumulator + count * count,
        0,
      );
      return sum + (squares - ratersPerSubject) / (ratersPerSubject * (ratersPerSubject - 1));
    }, 0) / subjects.length;

  const chanceAgreement = [...categoryTotals.values()].reduce(
    (sum, count) => sum + (count / totalRated) ** 2,
    0,
  );

  if (chanceAgreement === 1) return 1;

  return (proportionalAgreement - chanceAgreement) / (1 - chanceAgreement);
}

export const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

export const standardDeviation = (values) => {
  if (values.length < 2) return 0;
  const average = mean(values);
  return Math.sqrt(
    values.reduce((sum, value) => sum + (value - average) ** 2, 0) / (values.length - 1),
  );
};

export const round = (value, digits = 3) => Math.round(value * 10 ** digits) / 10 ** digits;

/**
 * Cost for providers that do not report a price in the response.
 *
 * The zapro route answers in plain OpenAI format without `usage.opencode`, but it does publish a price
 * list: `model_ratio` for input and `model_ratio * completion_ratio` for output in new-api quota units,
 * where $1 = 500 000 quota. So the price can be computed from the tokens the response already carries.
 */
export function priceFor(model, prices, usage) {
  const key = model.replace(/^pzp-/, "");
  const entry = prices?.models?.[key] ?? prices?.models?.[model];
  if (!entry) return null;

  const input = (usage.input / 1_000_000) * entry.inputPerM;
  const output = (usage.output / 1_000_000) * entry.outputPerM;
  return { input, output, total: input + output, source: "prices-file" };
}

/** Loads the recorded pilot transcript for one session key. */
export function loadSessionRecord(directory, key) {
  return JSON.parse(readFileSync(`${directory}/${key}.json`, "utf8"));
}
