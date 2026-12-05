#!/usr/bin/env node
/**
 * Spike: judge the same transcripts with an observation contract instead of points.
 *
 * The scoring judge spends most of its output on reasoning about "one point or two" and is unstable
 * exactly on the scale criteria that need that decision. This script asks the same model, on the same
 * transcripts and rubric, only what was observable: observed, the opposite was observed, or no
 * evidence either way, each with the evidence itself. It then measures agreement the same way as the
 * scoring run, so the two are comparable.
 *
 *   node scripts/coaching/measure-judge-observations.mjs --runs 5
 *
 * Reads the transcripts recorded in docs/research/coaching-simulator/sessions/, calls the provider
 * directly (no application state changes) and writes a report next to the scoring one.
 */

import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import process from "node:process";

import { OBSERVATION_PROMPT, buildObservationSchema } from "./judge-contracts.mjs";

const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgres://postgres:guidebook@127.0.0.1:41432/guidebook";
const PSQL = process.env.COACHING_PSQL ?? "psql";
const BASE_URL = process.env.OPENAI_BASE_URL ?? "http://127.0.0.1:8317/v1";
const API_KEY = process.env.OPENAI_API_KEY ?? "";
const MODEL = process.env.OPENAI_MODEL ?? "deepseek-v4.1-flash";
const SESSIONS_DIR =
  process.env.COACHING_OUT_DIR ?? "docs/research/coaching-simulator/sessions/2026-12-05";
const OUT_DIR =
  process.env.COACHING_AGREEMENT_DIR ?? "docs/research/coaching-simulator/judge-agreement";
const SCORING_REPORT = path.join(OUT_DIR, "2026-12-05.json");

const args = process.argv.slice(2);
const flag = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const runs = Number(flag("--runs") ?? 5);
const onlySession = flag("--session");

const quote = (value) => `'${String(value).replaceAll("'", "''")}'`;

function sql(query) {
  return execFileSync(PSQL, [DATABASE_URL, "-tAc", query], { encoding: "utf8" }).trim();
}

const loadThread = (threadId) => {
  const raw = sql(`
    with thread as (select * from ai_mentor_threads where id = ${quote(threadId)}),
    configuration as (
      select jc.id, jc.task_goal->>'ru' as task_goal, jc.passing_threshold_percent
        from ai_judge_configurations jc
        join ai_mentor_lessons aml on aml.id = jc.ai_mentor_lesson_id
        join thread on thread.ai_mentor_lesson_id = aml.id
    ),
    criteria as (
      select c.id, c.title->>'ru' as title, c.expected_behavior->>'ru' as expected_behavior,
             c.max_score, c.criterion_kind,
             (select json_agg(json_build_object('score', g.score, 'description', g.description->>'ru') order by g.score)
                from ai_judge_score_guidance g where g.criterion_id = c.id) as score_guidance
        from ai_judge_criteria c, configuration where c.configuration_id = configuration.id
    )
    select json_build_object(
      'lessonTitle', (select l.title->>'ru' from lessons l
        join chapters ch on ch.id = l.chapter_id
        join ai_mentor_lessons aml on aml.lesson_id = l.id
        join thread on thread.ai_mentor_lesson_id = aml.id limit 1),
      'language', (select user_language from thread),
      'transcript', (select string_agg(content, E'\\n' order by created_at) from ai_mentor_thread_messages
        where thread_id = ${quote(threadId)} and role <> 'system'),
      'criteria', (select coalesce(json_agg(json_build_object(
          'title', title, 'expectedBehavior', expected_behavior,
          'maxScore', max_score, 'criterionKind', criterion_kind)), '[]') from criteria)
    )`);

  return JSON.parse(raw);
};

const loadSessions = () =>
  ["marina", "dmitry", "svetlana"]
    .filter((key) => existsSync(path.join(SESSIONS_DIR, `${key}.json`)))
    .filter((key) => !onlySession || key === onlySession)
    .map((key) => {
      const record = JSON.parse(readFileSync(path.join(SESSIONS_DIR, `${key}.json`), "utf8"));
      return { key, threadId: record.threadId };
    });

/** criterionRef must be ordinal, so the criteria list is materialised with an explicit index. */
const withRefs = (criteria) =>
  criteria.map((criterion, index) => ({ ...criterion, criterionRef: `C${index + 1}` }));

async function observeWithRetry(payload, attempts = 3) {
  let lastError;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await observe(payload);
    } catch (error) {
      lastError = error;
      process.stdout.write(`  провайдер не ответил (${attempt}/${attempts}): ${error.message}\n`);
      await new Promise((resolve) => setTimeout(resolve, 2000 * attempt));
    }
  }

  throw lastError;
}

async function observe({ lessonTitle, language, transcript, criteria }) {
  const refs = withRefs(criteria);
  const system = OBSERVATION_PROMPT.replace("{{{lessonTitle}}}", lessonTitle)
    .replace("{{{language}}}", language)
    .replace(
      "{{{criteria}}}",
      JSON.stringify(
        refs.map(({ criterionRef, title, expectedBehavior, maxScore, criterionKind }) => ({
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

  const startedAt = Date.now();
  const response = await fetch(`${BASE_URL}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      reasoning_effort: "medium",
      messages: [
        { role: "system", content: system },
        {
          role: "user",
          content: `<student_submission>\n${transcript}\n</student_submission>`,
        },
      ],
      response_format: {
        type: "json_schema",
        json_schema: { name: "observations", schema: buildObservationSchema(criteria.length), strict: true },
      },
    }),
    signal: AbortSignal.timeout(600_000),
  });

  const body = await response.json();
  if (!response.ok) throw new Error(`provider failed: ${response.status} ${JSON.stringify(body).slice(0, 300)}`);

  const parsed = JSON.parse(body.choices[0].message.content);
  return {
    ...parsed,
    complete: parsed.observations?.length === criteria.length,
    seconds: Math.round((Date.now() - startedAt) / 1000),
    usage: body.usage ?? {},
  };
}

function fleissKappa(subjects, categories) {
  const [first] = subjects;
  if (!first) return null;

  const ratersPerSubject = first.statuses.length;
  const totalRated = subjects.length * ratersPerSubject;
  const categoryTotals = new Map(categories.map((category) => [category, 0]));

  for (const subject of subjects) {
    for (const status of subject.statuses) {
      categoryTotals.set(status, (categoryTotals.get(status) ?? 0) + 1);
    }
  }

  const proportionalAgreement =
    subjects.reduce((sum, subject) => {
      const counts = new Map();
      for (const status of subject.statuses) counts.set(status, (counts.get(status) ?? 0) + 1);
      const squares = [...counts.values()].reduce((acc, count) => acc + count * count, 0);
      return sum + (squares - ratersPerSubject) / (ratersPerSubject * (ratersPerSubject - 1));
    }, 0) / subjects.length;

  const chanceAgreement = [...categoryTotals.values()].reduce(
    (sum, count) => sum + (count / totalRated) ** 2,
    0,
  );

  if (chanceAgreement === 1) return 1;

  return (proportionalAgreement - chanceAgreement) / (1 - chanceAgreement);
}

const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

function summarise(session, criteria, results) {
  const observations = criteria.map((criterion, index) => {
    const statuses = results.map((result) => {
      const match = result.observations.find(
        (observation) => observation.criterionRef === `C${index + 1}`,
      );
      return match ? match.status : "missing";
    });
    const counts = new Map();
    for (const status of statuses) counts.set(status, (counts.get(status) ?? 0) + 1);
    const [modalStatus, modalCount] = [...counts.entries()].sort(
      (left, right) => right[1] - left[1],
    )[0];

    return {
      criterionRef: `C${index + 1}`,
      title: criterion.title,
      criterionKind: criterion.criterionKind,
      statuses,
      modalStatus,
      agreement: modalCount / statuses.length,
      stable: counts.size === 1,
    };
  });

  // The gate the observation contract would use: every mandatory criterion observed in every run.
  const mandatory = observations.filter((observation) => observation.criterionKind === "binary");
  const verdicts = results.map((_, runIndex) =>
    mandatory.every((observation) => observation.statuses[runIndex] === "observed"),
  );

  const categories = [...new Set(observations.flatMap((observation) => observation.statuses))];
  const tokens = results.map((result) => ({
    input: result.usage.prompt_tokens ?? 0,
    output: result.usage.completion_tokens ?? 0,
    reasoning: result.usage.completion_tokens_details?.reasoning_tokens ?? 0,
  }));

  return {
    session: session.key,
    runs: results.length,
    incompleteRuns: results.filter((result) => !result.complete).length,
    criteria: observations,
    fleissKappa: Math.round((fleissKappa(observations, categories) ?? 0) * 1000) / 1000,
    meanAgreement: Math.round(mean(observations.map((o) => o.agreement)) * 1000) / 1000,
    unstableCriteria: observations.filter((o) => !o.stable),
    mandatoryVerdicts: verdicts,
    mandatoryVerdictStable: new Set(verdicts).size === 1,
    tokens: {
      meanInput: Math.round(mean(tokens.map((t) => t.input))),
      meanOutput: Math.round(mean(tokens.map((t) => t.output))),
      meanReasoning: Math.round(mean(tokens.map((t) => t.reasoning))),
      meanTotal: Math.round(mean(tokens.map((t) => t.input + t.output))),
    },
    meanSeconds: Math.round(mean(results.map((result) => result.seconds))),
  };
}

const scoringBaseline = () =>
  existsSync(SCORING_REPORT)
    ? JSON.parse(readFileSync(SCORING_REPORT, "utf8")).reduce((accumulator, summary) => {
        accumulator[summary.session] = summary;
        return accumulator;
      }, {})
    : {};

function renderMarkdown(summaries, baseline) {
  const lines = [
    "# Спайк: наблюдения вместо баллов",
    "",
    `Модель: ${MODEL}, прогонов на стенограмму: ${summaries[0]?.runs ?? 0}, контракт — наблюдения без баллов.`,
    "",
    "| Сценарий | κ наблюдений | согласие | κ баллов | разброс баллов | нестабильных критериев | токенов на прогон |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...summaries.map((summary) => {
      const scoring = baseline[summary.session];
      return `| ${summary.session} | ${summary.fleissKappa} | ${Math.round(summary.meanAgreement * 100)} % | ${
        scoring?.fleissKappa ?? "—"
      } | ${scoring ? `${scoring.minTotal}–${scoring.maxTotal}` : "—"} | ${
        summary.unstableCriteria.length
      } | ${summary.tokens.meanTotal} |`;
    }),
    "",
    "## Нестабильные критерии",
    "",
  ];

  for (const summary of summaries) {
    if (!summary.unstableCriteria.length) {
      lines.push(`- **${summary.session}**: все критерии дали один статус во всех прогонах.`);
      continue;
    }

    lines.push(`- **${summary.session}**:`);
    for (const criterion of summary.unstableCriteria) {
      lines.push(
        `  - ${criterion.title}: ${criterion.statuses.join(", ")} — модальный статус в ${Math.round(
          criterion.agreement * 100,
        )} % прогонов`,
      );
    }
  }

  lines.push(
    "",
    "## Вердикт по обязательным критериям",
    "",
    "Наблюдательный контракт не ставит баллов, поэтому единственный возможный гейт — «все обязательные",
    "критерии observed». Ниже — что дал бы такой гейт в каждом прогоне.",
    "",
    "| Сценарий | Вердикты по прогонам | Стабилен |",
    "| --- | --- | --- |",
    ...summaries.map(
      (summary) =>
        `| ${summary.session} | ${summary.mandatoryVerdicts.map((verdict) => (verdict ? "сдано" : "нет")).join(", ")} | ${
          summary.mandatoryVerdictStable ? "да" : "**нет**"
        } |`,
    ),
    "",
    "## Цена",
    "",
    "| Сценарий | вход | выход | reasoning | всего | секунд на прогон |",
    "| --- | --- | --- | --- | --- | --- |",
    ...summaries.map(
      (summary) =>
        `| ${summary.session} | ${summary.tokens.meanInput} | ${summary.tokens.meanOutput} | ${summary.tokens.meanReasoning} | ${summary.tokens.meanTotal} | ${summary.meanSeconds} |`,
    ),
    "",
    "## Как читать",
    "",
    "- κ считается по одним и тем же трём категориям (`observed`, `opposite_observed`, `no_evidence`),",
    "  критерии — объекты, прогоны — оценщики. Сравнение κ с балльным прогоном корректно только как",
    "  порядок величины: шкала категорий разная.",
    "- «Вердикт стабилен» — самый важный столбец: это то, будет ли учащийся получать одинаковый ответ",
    "  при повторной проверке.",
    "",
  );

  return lines.join("\n");
}

async function main() {
  const sessions = loadSessions();
  if (!sessions.length) throw new Error(`no recorded sessions in ${SESSIONS_DIR}`);

  const summaries = [];
  for (const session of sessions) {
    const thread = loadThread(session.threadId);
    if (!thread.transcript) throw new Error(`thread ${session.threadId} has no transcript`);

    process.stdout.write(`${session.key}: ${runs} прогонов наблюдений\n`);
    const results = [];
    for (let index = 0; index < runs; index += 1) {
      const result = await observeWithRetry(thread);
      results.push(result);
      const observed = result.observations.filter((o) => o.status === "observed").length;
      process.stdout.write(
        `  прогон ${index + 1}: observed ${observed}/${result.observations.length}${
          result.complete ? "" : " НЕПОЛНЫЙ ОТВЕТ"
        }, токенов ${result.usage.total_tokens ?? 0}, ${result.seconds}s\n`,
      );
    }

    summaries.push(summarise(session, thread.criteria, results));
  }

  mkdirSync(OUT_DIR, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 10);
  writeFileSync(path.join(OUT_DIR, `${stamp}-observations.json`), JSON.stringify(summaries, null, 2));
  writeFileSync(
    path.join(OUT_DIR, `${stamp}-observations.md`),
    renderMarkdown(summaries, scoringBaseline()),
  );

  for (const summary of summaries) {
    process.stdout.write(
      `${summary.session}: κ=${summary.fleissKappa} согласие=${Math.round(summary.meanAgreement * 100)}% нестабильных=${summary.unstableCriteria.length} вердикт стабилен=${summary.mandatoryVerdictStable} токенов=${summary.tokens.meanTotal}\n`,
    );
  }
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
});
