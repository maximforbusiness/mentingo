#!/usr/bin/env node
/**
 * Reproducible cost measurement for one judgement.
 *
 * It rebuilds the request the judge actually sends — the real prompt template from packages/prompts,
 * the rubric of a recorded lesson and the recorded transcript — calls the provider once and prints the
 * token usage. Two independent axes can be varied, because conflating them produced an earlier wrong
 * conclusion ("observations are 2.4x cheaper") that was really prompt length plus contract:
 *
 *   --contract score|observations        what the model must return
 *   --prompt   production|observations   which system prompt it reads
 *   --model    any model the provider serves
 *
 * The honest counterfactual for "how much does weighing points cost" is
 * `--contract observations --prompt production`: identical system prompt, only the output contract
 * changes. The product artefact (an observation prompt with its own guardrails) is
 * `--contract observations --prompt observations`.
 *
 *   node scripts/coaching/measure-judge-tokens.mjs
 *   node scripts/coaching/measure-judge-tokens.mjs --contract observations --prompt production
 *   node scripts/coaching/measure-judge-tokens.mjs --contract observations --prompt observations --effort low
 *
 * For many runs per transcript and for kappa, use `compare-judge-models.mjs`, which shares the same
 * harness; this script stays the single-call probe.
 */

import { readFileSync } from "node:fs";
import process from "node:process";

import {
  buildSystemPrompt,
  evaluateObservationAnswer,
  evaluateScoreAnswer,
  loadThread,
  requestJudge,
} from "./judge-harness.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
};

const contract = flag("--contract", "score");
const promptSource = flag("--prompt", contract === "score" ? "production" : "observations");
const effort = flag("--effort", "medium");
const sessionKey = flag("--session", "marina");
const MODEL = flag("--model", process.env.OPENAI_MODEL ?? "deepseek-v4.1-flash");
const SESSIONS_DIR =
  process.env.COACHING_OUT_DIR ?? "docs/research/coaching-simulator/sessions/2026-12-05";

async function main() {
  const record = JSON.parse(readFileSync(`${SESSIONS_DIR}/${sessionKey}.json`, "utf8"));
  const thread = loadThread(record.threadId);
  if (!thread.transcript) throw new Error(`thread ${record.threadId} has no transcript`);

  const system = buildSystemPrompt(thread, { contract, promptSource });
  const response = await requestJudge({ model: MODEL, system, thread, contract, effort });
  const evaluation =
    contract === "score"
      ? evaluateScoreAnswer(response.parsed, thread)
      : evaluateObservationAnswer(response.parsed, thread);

  process.stdout.write(
    `${JSON.stringify(
      {
        model: MODEL,
        contract,
        prompt: promptSource,
        effort,
        session: sessionKey,
        seconds: response.seconds,
        systemChars: system.length,
        transcriptChars: thread.transcript.length,
        criteria: thread.criteria.length,
        usage: response.usage,
        contractOk: evaluation.ok,
        ...(evaluation.ok
          ? contract === "score"
            ? { score: evaluation.score, maxScore: evaluation.maxScore, passed: evaluation.passed }
            : { statuses: evaluation.statuses.map((item) => item.status) }
          : { contractFailure: evaluation.reason }),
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
