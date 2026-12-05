#!/usr/bin/env node
/**
 * Measures how repeatable the AI Judge is on one and the same transcript.
 *
 * The judge is a model with reasoning enabled and no sampling controls, so the same conversation can
 * be scored differently on a second run. That matters more than it looks: if the judge is random,
 * a failed attempt may be a coin flip and the QA harness would be measuring its own noise. This
 * script re-judges the recorded threads N times, then reports per-criterion stability, the spread of
 * the total, and Fleiss' kappa across criteria treated as subjects and runs as raters.
 *
 *   node scripts/coaching/measure-judge-agreement.mjs --runs 5
 *   node scripts/coaching/measure-judge-agreement.mjs --runs 5 --session marina
 *
 * Judging requires an active thread and completes it, so the thread status is set back to active
 * before every run. The judgement row is upserted, which is what the application does on a retake.
 */

import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const BASE_URL = process.env.COACHING_BASE_URL ?? "http://127.0.0.1:41080";
const HOST = process.env.COACHING_HOST ?? "tenant2.lms.localhost:41080";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgres://postgres:guidebook@127.0.0.1:41432/guidebook";
const PSQL = process.env.COACHING_PSQL ?? "psql";
const STUDENT_EMAIL = process.env.COACHING_STUDENT ?? "student+tenant2@example.com";
const STUDENT_PASSWORD = process.env.COACHING_PASSWORD ?? "password";
const SESSIONS_DIR =
  process.env.COACHING_OUT_DIR ?? "docs/research/coaching-simulator/sessions/2026-12-05";
const OUT_DIR = process.env.COACHING_AGREEMENT_DIR ?? "docs/research/coaching-simulator/judge-agreement";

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

async function login() {
  const response = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { Host: HOST, Origin: `http://${HOST}`, "Content-Type": "application/json" },
    body: JSON.stringify({ email: STUDENT_EMAIL, password: STUDENT_PASSWORD }),
  });

  if (!response.ok) throw new Error(`login failed: ${response.status}`);

  return response.headers
    .getSetCookie()
    .map((entry) => entry.split(";")[0])
    .join("; ");
}

/**
 * Judging completes the thread and advances the course learning state, and the write interceptor
 * rejects a thread whose stored learning state is no longer the current one. Re-aligning both is what
 * a retake does, and it is required before judging the same transcript again.
 */
function activateThread(threadId) {
  sql(`update ai_mentor_threads thread
          set status = 'active',
              learning_state_id = (
                select state.id
                  from course_learning_states state
                  join chapters on chapters.course_id = state.course_id
                  join lessons on lessons.chapter_id = chapters.id
                  join ai_mentor_lessons mentor_lesson on mentor_lesson.lesson_id = lessons.id
                 where mentor_lesson.id = thread.ai_mentor_lesson_id
                   and state.student_id = thread.user_id
                   and state.kind = 'current'
                 limit 1
              )
        where thread.id = ${quote(threadId)}`);
}

async function judgeOnce(cookie, threadId) {
  activateThread(threadId);
  const response = await fetch(`${BASE_URL}/api/ai/judge/${threadId}`, {
    method: "POST",
    headers: { Host: HOST, Origin: `http://${HOST}`, Cookie: cookie },
  });
  const body = await response.json();

  if (!response.ok) throw new Error(`judge failed: ${response.status} ${JSON.stringify(body)}`);

  return body.data;
}

const loadThreads = () => {
  const keys = existsSync(SESSIONS_DIR)
    ? ["marina", "dmitry", "svetlana"].filter((key) =>
        existsSync(path.join(SESSIONS_DIR, `${key}.json`)),
      )
    : [];

  return keys
    .filter((key) => !onlySession || key === onlySession)
    .map((key) => {
      const record = JSON.parse(readFileSync(path.join(SESSIONS_DIR, `${key}.json`), "utf8"));
      return { key, threadId: record.threadId, turns: record.turns.length - 1 };
    });
};

/** Fleiss' kappa over criteria as subjects and judging runs as raters. */
function fleissKappa(subjects, categories) {
  const [firstSubject] = subjects;
  if (!firstSubject) return null;

  const ratersPerSubject = firstSubject.scores.length;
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

const standardDeviation = (values) => {
  if (values.length < 2) return 0;
  const average = mean(values);
  return Math.sqrt(
    values.reduce((sum, value) => sum + (value - average) ** 2, 0) / (values.length - 1),
  );
};

function summarise(session, judgements) {
  const firstRun = judgements[0];
  const criteria = firstRun.criteria.map((criterion) => {
    const scores = judgements.map((judgement) => {
      const match = judgement.criteria.find(
        (candidate) => candidate.criterionId === criterion.criterionId,
      );
      return match ? match.awardedScore : Number.NaN;
    });
    const counts = new Map();
    for (const score of scores) counts.set(score, (counts.get(score) ?? 0) + 1);
    const [modalScore, modalCount] = [...counts.entries()].sort((left, right) => right[1] - left[1])[0];

    return {
      criterionId: criterion.criterionId,
      title: criterion.title,
      maxScore: criterion.maxScore,
      scores,
      modalScore,
      agreement: modalCount / scores.length,
      distinctScores: counts.size,
    };
  });

  const totals = judgements.map((judgement) => judgement.score);
  const categories = [...new Set(criteria.flatMap((criterion) => criterion.scores))].sort();

  return {
    session: session.key,
    threadId: session.threadId,
    runs: judgements.length,
    totals,
    minTotal: Math.min(...totals),
    maxTotal: Math.max(...totals),
    meanTotal: Math.round(mean(totals) * 100) / 100,
    stdevTotal: Math.round(standardDeviation(totals) * 100) / 100,
    passedVerdicts: judgements.map((judgement) => judgement.passed),
    unstableCriteria: criteria.filter((criterion) => criterion.distinctScores > 1),
    criteria,
    fleissKappa: Math.round((fleissKappa(criteria, categories) ?? 0) * 1000) / 1000,
    meanAgreement: Math.round(mean(criteria.map((criterion) => criterion.agreement)) * 1000) / 1000,
  };
}

function renderMarkdown(summaries) {
  const lines = [
    "# Насколько повторяем судья",
    "",
    `Модель: ${process.env.OPENAI_MODEL ?? "по умолчанию"}, прогонов на стенограмму: ${summaries[0]?.runs ?? 0}.`,
    "",
    "Одна и та же стенограмма, одна и та же рубрика, разные прогоны судьи.",
    "",
    "| Сценарий | Баллы по прогонам | min–max | среднее | σ | κ Флейса | согласие по критериям |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...summaries.map(
      (summary) =>
        `| ${summary.session} | ${summary.totals.join(", ")} | ${summary.minTotal}–${summary.maxTotal} | ${summary.meanTotal} | ${summary.stdevTotal} | ${summary.fleissKappa} | ${Math.round(summary.meanAgreement * 100)} % |`,
    ),
    "",
    "## Нестабильные критерии",
    "",
  ];

  for (const summary of summaries) {
    if (!summary.unstableCriteria.length) {
      lines.push(`- **${summary.session}**: все критерии дали одинаковый балл во всех прогонах.`);
      continue;
    }

    lines.push(`- **${summary.session}**:`);
    for (const criterion of summary.unstableCriteria) {
      lines.push(
        `  - ${criterion.title} (0–${criterion.maxScore}): ${criterion.scores.join(", ")} — балл, совпавший с модой, в ${Math.round(criterion.agreement * 100)} % прогонов`,
      );
    }
  }

  lines.push(
    "",
    "## Как читать",
    "",
    "- κ Флейса считает критерии объектами, а прогоны — оценщиками: 1,0 — полное совпадение, 0 —",
    "  случайное, ниже 0 — систематическое расхождение.",
    "- «Согласие по критериям» — средняя доля прогонов, давших самый частый балл по каждому критерию.",
    "- Нестабильность одной шкалы на 1 балл двигает сумму, но не обязательно вердикт; нестабильность",
    "  обязательного критерия переворачивает `passed`.",
    "",
  );

  return lines.join("\n");
}

async function main() {
  const threads = loadThreads();
  if (!threads.length) throw new Error(`no recorded sessions in ${SESSIONS_DIR}`);

  const cookie = await login();
  const summaries = [];

  for (const session of threads) {
    process.stdout.write(`${session.key}: ${runs} прогонов судьи\n`);
    const judgements = [];
    for (let index = 0; index < runs; index += 1) {
      const judgement = await judgeOnce(cookie, session.threadId);
      judgements.push(judgement);
      process.stdout.write(
        `  прогон ${index + 1}: ${judgement.score}/${judgement.maxScore}, passed=${judgement.passed}\n`,
      );
    }
    summaries.push(summarise(session, judgements));
  }

  mkdirSync(OUT_DIR, { recursive: true });
  const stamp = new Date().toISOString().slice(0, 10);
  writeFileSync(path.join(OUT_DIR, `${stamp}.json`), JSON.stringify(summaries, null, 2));
  writeFileSync(path.join(OUT_DIR, `${stamp}.md`), renderMarkdown(summaries));

  for (const summary of summaries) {
    process.stdout.write(
      `${summary.session}: ${summary.totals.join("/")} κ=${summary.fleissKappa} согласие=${Math.round(summary.meanAgreement * 100)}% нестабильных критериев=${summary.unstableCriteria.length}\n`,
    );
  }
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
});
