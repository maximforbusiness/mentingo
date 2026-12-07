#!/usr/bin/env node
/**
 * Compares judge models on the same transcripts, rubric and contract.
 *
 * Fairness rules this script enforces, because earlier comparisons broke them:
 * - the same transcripts, the same rubric and the same output schema for every model;
 * - every model runs the same number of times per transcript, so kappa is comparable;
 * - a refusal or a malformed answer is recorded, not retried into a nicer number: a model that cannot
 *   hold the contract should look broken in the report;
 * - the prompt is the shipped `judge-prompt.yaml` unless `--prompt observations` is passed, so a
 *   contract comparison never silently becomes a prompt comparison.
 *
 *   node scripts/coaching/compare-judge-models.mjs --probe
 *   node scripts/coaching/compare-judge-models.mjs --models deepseek-v4.1-flash,gpt-6.2-sol --runs 5
 *   node scripts/coaching/compare-judge-models.mjs --models pzp-gpt-6.2-sol --runs 5 --contract observations
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

import {
  API_KEY,
  BASE_URL,
  buildSystemPrompt,
  evaluateObservationAnswer,
  evaluateScoreAnswer,
  fleissKappa,
  loadRubricFile,
  loadSessionRecord,
  loadThread,
  mean,
  priceFor,
  requestJudge,
  round,
  standardDeviation,
  withRefs,
} from "./judge-harness.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
};
const has = (name) => args.includes(name);

const models = (flag("--models", "deepseek-v4.1-flash") ?? "").split(",").filter(Boolean);
const runs = Number(flag("--runs", 5));
const concurrency = Number(flag("--concurrency", 3));
const contract = flag("--contract", "score");
const promptSource = flag("--prompt", contract === "score" ? "production" : "observations");
const effort = flag("--effort", "medium");
const onlySession = flag("--session");
const fromReport = flag("--from-report");
const tag = flag("--tag");
const pricesFile = flag("--prices");
const rubricFile = flag("--rubric");
const SESSIONS_DIR =
  process.env.COACHING_OUT_DIR ?? "docs/research/coaching-simulator/sessions/2026-12-05";
const OUT_DIR = process.env.COACHING_MODELS_DIR ?? "docs/research/coaching-simulator/judge-models";
const SESSION_KEYS = ["marina", "dmitry", "svetlana"];

const date = new Date().toISOString().slice(0, 10);

async function probe() {
  const rows = [];
  for (const model of models) {
    const startedAt = Date.now();
    try {
      const response = await fetch(`${BASE_URL}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: "Reply with the single word: ready" }],
          max_tokens: 20,
        }),
        signal: AbortSignal.timeout(120_000),
      });
      const body = await response.json();
      const status = response.ok
        ? `ok (${JSON.stringify(body.choices?.[0]?.message?.content ?? "").slice(0, 24)})`
        : `fail: ${JSON.stringify(body?.error ?? body).slice(0, 160)}`;
      rows.push(`${model}: ${status} ${Date.now() - startedAt} ms`);
    } catch (error) {
      rows.push(`${model}: request error: ${error.message}`);
    }
  }
  process.stdout.write(`${rows.join("\n")}\n`);
}

async function runPool(tasks, limit) {
  const results = new Array(tasks.length);
  let next = 0;

  const workers = Array.from({ length: Math.min(limit, tasks.length) }, async () => {
    while (next < tasks.length) {
      const index = next;
      next += 1;
      results[index] = await tasks[index]();
    }
  });

  await Promise.all(workers);
  return results;
}

const rubricSubjects = (thread) =>
  withRefs(thread.criteria).map((criterion) => ({
    criterionRef: criterion.criterionRef,
    title: criterion.title,
    maxScore: criterion.maxScore,
    criterionKind: criterion.criterionKind,
  }));

/**
 * Subjects come from the rubric, never from the model's answer: a criterion the model forgot must show up
 * as a failed run, not as a criterion that happens to agree with itself.
 */
function summariseSubjects(
  session,
  subjects,
  valuesByRef,
  { runs, totals, passedVerdicts, feedbackByRef },
) {
  const criteria = subjects.map((subject) => {
    const values = valuesByRef.get(subject.criterionRef) ?? [];
    const counts = new Map();
    for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
    const [modalValue, modalCount] = [...counts.entries()].sort(
      (left, right) => right[1] - left[1],
    )[0] ?? [null, 0];

    return {
      criterionRef: subject.criterionRef,
      title: subject.title,
      maxScore: subject.maxScore,
      scores: values,
      modalScore: modalValue,
      agreement: runs > 0 ? modalCount / runs : 0,
      distinctScores: counts.size,
      feedback: feedbackByRef?.get(subject.criterionRef) ?? [],
    };
  });

  const categories = [...new Set(criteria.flatMap((criterion) => criterion.scores))].sort();
  const kappa = fleissKappa(criteria, categories);

  return {
    session,
    runs,
    totals,
    meanTotal: totals.length ? round(mean(totals), 2) : null,
    stdevTotal: totals.length > 1 ? round(standardDeviation(totals), 2) : null,
    passedVerdicts,
    unstableCriteria: criteria.filter((criterion) => criterion.distinctScores > 1).length,
    fleissKappa: kappa === null ? null : round(kappa),
    meanAgreement: round(mean(criteria.map((criterion) => criterion.agreement))),
    criteria,
  };
}

function collectValues(evaluations, pick) {
  const valuesByRef = new Map();
  for (const evaluation of evaluations) {
    for (const item of pick(evaluation)) {
      const list = valuesByRef.get(item.criterionRef) ?? [];
      list.push(item.value);
      valuesByRef.set(item.criterionRef, list);
    }
  }
  return valuesByRef;
}

async function judgeModel(model, sessions, threadsBySession) {
  const tasks = [];

  for (const session of sessions) {
    const thread = threadsBySession.get(session.key);
    const system = buildSystemPrompt(thread, { contract, promptSource });

    for (let index = 0; index < runs; index += 1) {
      tasks.push(async () => {
        const startedAt = Date.now();
        try {
          const response = await requestJudge({
            model,
            system,
            thread,
            contract,
            effort,
          });
          const evaluation = response.parseError
            ? { ok: false, reason: response.parseError }
            : contract === "score"
              ? evaluateScoreAnswer(response.parsed, thread)
              : evaluateObservationAnswer(response.parsed, thread);

          if (!evaluation.ok) {
            process.stdout.write(
              `  ${model} / ${session.key}: контракт нарушен — ${evaluation.reason}\n`,
            );
            return {
              session: session.key,
              ok: false,
              contractViolation: true,
              seconds: response.seconds,
              usage: response.usage,
              error: evaluation.reason,
            };
          }

          return {
            session: session.key,
            ok: true,
            seconds: response.seconds,
            usage: response.usage,
            evaluation,
            systemChars: system.length,
          };
        } catch (error) {
          process.stdout.write(`  ${model} / ${session.key}: ${error.message}\n`);
          return {
            session: session.key,
            ok: false,
            seconds: Math.round((Date.now() - startedAt) / 1000),
            error: error.message,
            fatal: Boolean(error.fatal),
          };
        }
      });
    }
  }

  const results = await runPool(tasks, concurrency);
  const prices = pricesFile ? JSON.parse(readFileSync(pricesFile, "utf8")) : null;
  const fatal = results.find((result) => result.fatal);
  const failures = results.filter((result) => !result.ok);

  const perSession = sessions.map((session) => {
    const sessionResults = results.filter((result) => result.session === session.key && result.ok);
    if (sessionResults.length < 2) {
      return { session: session.key, runs: sessionResults.length, insufficientRuns: true };
    }

    const subjects = rubricSubjects(threadsBySession.get(session.key));

    if (contract === "score") {
      return summariseSubjects(
        session.key,
        subjects,
        collectValues(sessionResults, (result) =>
          result.evaluation.criterionScores.map((item) => ({
            criterionRef: item.criterionRef,
            value: item.awardedScore,
          })),
        ),
        {
          runs: sessionResults.length,
          totals: sessionResults.map((result) => result.evaluation.score),
          passedVerdicts: sessionResults.map((result) => result.evaluation.passed),
          feedbackByRef: collectValues(sessionResults, (result) =>
            result.evaluation.criterionScores.map((item) => ({
              criterionRef: item.criterionRef,
              value: item.feedback,
            })),
          ),
        },
      );
    }

    const mandatoryRefs = threadsBySession.get(session.key)?.mandatoryRefs ?? [];
    const gateVerdicts = sessionResults.map((result) =>
      mandatoryRefs.every(
        (ref) =>
          result.evaluation.statuses.find((item) => item.criterionRef === ref)?.status ===
          "observed",
      ),
    );

    return summariseSubjects(
      session.key,
      subjects,
      collectValues(sessionResults, (result) =>
        result.evaluation.statuses.map((item) => ({
          criterionRef: item.criterionRef,
          value: item.status,
        })),
      ),
      {
        runs: sessionResults.length,
        totals: [],
        passedVerdicts: gateVerdicts,
        feedbackByRef: collectValues(sessionResults, (result) =>
          result.evaluation.statuses.map((item) => ({
            criterionRef: item.criterionRef,
            value: item.evidence ?? "",
          })),
        ),
      },
    );
  });

  if (prices) {
    for (const result of results) {
      if (!result.ok || (result.usage.cost ?? 0) > 0) continue;
      const priced = priceFor(model, prices, result.usage);
      if (!priced) continue;
      result.usage.cost = priced.total;
      result.usage.billingSource = `price-list (${prices.source})`;
    }
  }

  const billedButRejected = results.filter(
    (result) => !result.ok && result.usage && result.usage.total > 0,
  );
  const usable = results.filter((result) => result.ok);
  const kappas = perSession
    .filter((session) => !session.insufficientRuns && session.fleissKappa !== null)
    .map((session) => session.fleissKappa);
  const contractViolations = results.filter((result) => result.contractViolation).length;

  return {
    model,
    contract,
    prompt: promptSource,
    effort,
    runs,
    ok: results.length - failures.length,
    failed: failures.length,
    contractViolations,
    fatalReason: fatal?.error,
    meanSeconds: usable.length ? round(mean(usable.map((result) => result.seconds)), 1) : null,
    meanTokens: usable.length ? Math.round(mean(usable.map((result) => result.usage.total))) : null,
    meanReasoningTokens: usable.length
      ? Math.round(mean(usable.map((result) => result.usage.reasoning)))
      : null,
    meanSystemChars: usable.length ? Math.round(mean(usable.map((r) => r.systemChars))) : null,
    meanCost: usable.length ? round(mean(usable.map((result) => result.usage.cost ?? 0)), 5) : null,
    totalInput: usable.reduce((sum, result) => sum + result.usage.input, 0),
    totalOutput: usable.reduce((sum, result) => sum + result.usage.output, 0),
    rejectedCalls: billedButRejected.length,
    rejectedInput: billedButRejected.reduce((sum, result) => sum + result.usage.input, 0),
    rejectedOutput: billedButRejected.reduce((sum, result) => sum + result.usage.output, 0),
    totalCost: round(
      results.reduce((sum, result) => sum + (result.usage?.cost ?? 0), 0),
      5,
    ),
    billingSources: [
      ...new Set(usable.map((result) => result.usage.billingSource).filter(Boolean)),
    ],
    priceSource: prices ? prices.source : null,
    meanKappa: kappas.length ? round(mean(kappas)) : null,
    minKappa: kappas.length ? Math.min(...kappas) : null,
    sessions: perSession,
    failures: failures.map((failure) => failure.error),
  };
}

function renderMarkdown(report, baseline, dataFile = `${report.date}.json`) {
  const lines = [
    `# Сравнение моделей-оценщиков (${report.date})${report.tag ? ` — ${report.tag}` : ""}`,
    "",
    `Контракт: \`${report.contract}\`, промпт: \`${report.prompt}\`, прогонов на стенограмму: ${report.runs},`,
    `\`reasoning_effort\`: \`${report.effort}\`, стенограммы: ${report.sessions.join(", ")}.`,
    "Каждая модель получает один и тот же промпт, рубрику, транскрипт и JSON-схему ответа.",
    "",
    "## Сводка",
    "",
    "| Модель | средний κ | минимум κ | согласие | нестабильных | провалов | нарушили контракт | сек/вызов | токенов | $ за вызов | $ всего |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];

  const rows = [...report.results].sort(
    (left, right) => (right.meanKappa ?? -1) - (left.meanKappa ?? -1),
  );
  for (const result of rows) {
    const usable = result.sessions.filter((session) => !session.insufficientRuns);
    if (!usable.length) {
      lines.push(
        `| \`${result.model}\` | — | — | — | — | ${result.failed}/${result.runs * report.sessions.length} | ${result.contractViolations} | — | — | — | ${result.totalCost ?? "—"} |`,
      );
      continue;
    }
    const agreement = round(mean(usable.map((session) => session.meanAgreement)));
    const unstable = usable.reduce((sum, session) => sum + session.unstableCriteria, 0);
    const priceCell = (value) => (result.totalCost > 0 ? value : "—");
    lines.push(
      `| \`${result.model}\` | ${result.meanKappa ?? "—"} | ${result.minKappa ?? "—"} | ${agreement} | ${unstable} | ${
        result.failed
      } | ${result.contractViolations} | ${result.meanSeconds ?? "—"} | ${result.meanTokens ?? "—"} | ${
        result.meanCost === null ? "—" : priceCell(result.meanCost)
      } | ${priceCell(result.totalCost ?? 0)} |`,
    );
  }

  if (report.fatalReason) {
    lines.push("", "**Провайдер отказал в запросах:** `" + report.fatalReason.slice(0, 300) + "`");
  }

  const withFailures = rows.filter((result) => result.failures.length);
  if (withFailures.length) {
    lines.push("", "## Почему прогоны не зачтены", "");
    for (const result of withFailures) {
      const reasons = new Map();
      for (const reason of result.failures) {
        reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
      }
      lines.push(`- \`${result.model}\`:`);
      for (const [reason, count] of reasons) {
        lines.push(`  - ${count}× ${reason.replaceAll("\n", " ").slice(0, 200)}`);
      }
    }
  }

  const paid = report.results.filter((result) => (result.totalCost ?? 0) > 0);
  const total = report.results.reduce((sum, result) => sum + (result.totalCost ?? 0), 0);
  if (paid.length) {
    lines.push(
      "",
      `Итого по прогону: **$${total.toFixed(4)}**. Источник цены: поле ` +
        "`usage.opencode.list_cost` из ответа, если маршрут его отдаёт, иначе прайс провайдера из " +
        "`--prices` (тогда `billing_source` = `price-list`).",
    );
  } else {
    lines.push(
      "",
      "Цену этих вызовов провайдер в ответе не сообщает: в теле ответа нет `usage.opencode`, он есть только",
      "у маршрута через сервис-подписку. Значит цену надо брать из прайса провайдера:",
      "`--prices docs/research/coaching-simulator/judge-models/provider-prices.json` посчитает стоимость по",
      "токанам ответа (`model_ratio` x токены, $1 = 500 000 квоты). Пустые столбцы означают, что прайс не",
      "передан, а не «бесплатно».",
    );
  }

  lines.push("", "## По стенограммам", "");
  for (const result of rows) {
    lines.push(`### \`${result.model}\``, "");
    if (baseline && result.model !== baseline.model) {
      lines.push(`Сравнение с \`${baseline.model}\` (та же метрика, другие прогоны).`, "");
    }
    // Runs matter: a kappa over two raters is not the same measurement as one over five, and averaging
    // them without saying so turns a broken model into a competitive one.
    lines.push("| Стенограмма | прогонов | κ | согласие | нестабильных | ср. балл |");
    lines.push("| --- | --- | --- | --- | --- | --- |");
    for (const session of result.sessions) {
      if (session.insufficientRuns) {
        lines.push(`| ${session.session} | ${session.runs} | — | — | — | — |`);
        continue;
      }
      lines.push(
        `| ${session.session} | ${session.runs} | ${session.fleissKappa ?? "—"} | ${session.meanAgreement} | ${session.unstableCriteria} | ${session.meanTotal ?? "—"} |`,
      );
    }
    lines.push("");
  }

  lines.push(
    "## Как читать",
    "",
    "- κ ниже 0.4 — модель не годится в оценщики: разброс неотличим от случайного.",
    "- κ 0.4–0.6 — годится только как советник, вердикт по ней выставлять нельзя.",
    "- κ выше 0.75 — уровень текущего балльного контракта на этих трёх стенограммах.",
    "- Один провал провайдера ещё не значит «модель плохая»: смотрите, повторяется ли ошибка.",
    "- Нарушение контракта (неполный набор критериев, балл вне диапазона, неизвестный статус) — это",
    "  провал прогона, а не отдельная категория в κ: κ считается только по прогонам, прошедшим проверку",
    "  формы, и не выводится, если число рейтеров у критериев разошлось.",
    "",
    `Отчёт сгенерирован \`scripts/coaching/compare-judge-models.mjs\`, машиночитаемые данные — \`${dataFile}\`.`,
  );

  return lines.join("\n");
}

/**
 * Recomputes metrics from an already written report and rewrites it. The saved answers carry every status
 * or score per criterion, so a correction to the agreement maths must never cost another paid run.
 */
function recomputeFromReport(file) {
  const report = JSON.parse(readFileSync(file, "utf8"));

  for (const result of report.results) {
    result.sessions = result.sessions.map((session) => {
      if (session.insufficientRuns) return session;

      const runs = session.runs;
      const criteria = session.criteria.map((criterion) => {
        const values = criterion.scores;
        const counts = new Map();
        for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
        const [modalValue, modalCount] = [...counts.entries()].sort(
          (left, right) => right[1] - left[1],
        )[0] ?? [null, 0];

        return {
          ...criterion,
          modalScore: modalValue,
          agreement: runs > 0 ? modalCount / runs : 0,
          distinctScores: counts.size,
        };
      });

      const categories = [...new Set(criteria.flatMap((criterion) => criterion.scores))].sort();
      const kappa = fleissKappa(criteria, categories);

      return {
        ...session,
        criteria,
        unstableCriteria: criteria.filter((criterion) => criterion.distinctScores > 1).length,
        fleissKappa: kappa === null ? null : round(kappa),
        meanAgreement: round(mean(criteria.map((criterion) => criterion.agreement))),
      };
    });

    const kappas = result.sessions
      .filter((session) => !session.insufficientRuns && session.fleissKappa !== null)
      .map((session) => session.fleissKappa);

    result.meanKappa = kappas.length ? round(mean(kappas)) : null;
    result.meanKappaSessions = kappas.length;
    result.minKappa = kappas.length ? Math.min(...kappas) : null;
  }

  writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`);
  const markdown = file.replace(/\.json$/, ".md");
  writeFileSync(markdown, `${renderMarkdown(report, undefined, path.basename(file))}\n`);
  process.stdout.write(`пересчитано: ${file}\nперерисовано: ${markdown}\n`);

  for (const result of report.results) {
    process.stdout.write(
      `${result.model}: κ=${result.meanKappa ?? "—"} (min ${result.minKappa ?? "—"})\n`,
    );
  }
}

async function main() {
  if (fromReport) {
    recomputeFromReport(fromReport);
    return;
  }

  if (has("--probe")) {
    await probe();
    return;
  }

  const available = SESSION_KEYS.filter((key) =>
    existsSync(path.join(SESSIONS_DIR, `${key}.json`)),
  ).filter((key) => !onlySession || key === onlySession);

  if (!available.length) throw new Error(`нет записанных стенограмм в ${SESSIONS_DIR}`);

  const sessions = available.map((key) => ({
    key,
    threadId: loadSessionRecord(SESSIONS_DIR, key).threadId,
  }));

  const threadsBySession = new Map(
    sessions.map((session) => [session.key, loadThread(session.threadId)]),
  );

  if (rubricFile) {
    const { rubric, criteria } = loadRubricFile(rubricFile);
    for (const thread of threadsBySession.values()) {
      thread.criteria = criteria.map((criterion) => ({ ...criterion }));
      thread.rubricId = rubric.id;
      thread.mandatoryRefs = criteria
        .filter((criterion) => criterion.mandatory)
        .map((criterion) => criterion.criterionRef);
    }
    process.stdout.write(`рубрика: ${rubric.id}\n`);
  }

  const results = [];
  for (const model of models) {
    process.stdout.write(`\n=== ${model} (${contract}/${promptSource}) ===\n`);
    const result = await judgeModel(model, sessions, threadsBySession);
    process.stdout.write(
      `  κ=${result.meanKappa ?? "—"} провалов=${result.failed} токенов≈${result.meanTokens ?? "—"}\n`,
    );
    results.push(result);
  }

  const report = {
    date,
    contract,
    prompt: promptSource,
    effort,
    runs,
    tag: tag ?? null,
    sessions: sessions.map((session) => session.key),
    results,
  };

  mkdirSync(OUT_DIR, { recursive: true });
  const suffix = `${contract === "score" ? "" : `-${contract}`}${tag ? `-${tag}` : ""}`;
  writeFileSync(`${OUT_DIR}/${date}${suffix}.json`, `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(`${OUT_DIR}/${date}${suffix}.md`, `${renderMarkdown(report)}\n`);
  process.stdout.write(`\nотчёт: ${OUT_DIR}/${date}${suffix}.md\n`);
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
});
