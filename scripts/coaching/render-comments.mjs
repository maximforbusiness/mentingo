#!/usr/bin/env node
/**
 * Renders the judge's comments for reading and rating.
 *
 * The agreement reports keep scores in a compact form; comments are what a learner actually reads, so they
 * need to be readable side by side. This prints one block per model: transcript, criterion, score and the
 * comment of the first run (or every run with --all-runs).
 *
 *   node scripts/coaching/render-comments.mjs docs/research/coaching-simulator/judge-models/2026-12-07-comments.json
 *   node scripts/coaching/render-comments.mjs <report.json> --all-runs --session marina
 */

import { readFileSync } from "node:fs";
import process from "node:process";

const [file] = process.argv.slice(2).filter((argument) => !argument.startsWith("--"));
const args = process.argv.slice(2);
const flag = (name) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};

const onlySession = flag("--session");
const allRuns = args.includes("--all-runs");

if (!file) {
  process.stderr.write("usage: render-comments.mjs <report.json> [--session key] [--all-runs]\n");
  process.exit(1);
}

const report = JSON.parse(readFileSync(file, "utf8"));

for (const result of report.results) {
  process.stdout.write(`\n# ${result.model} (κ ${result.meanKappa ?? "—"})\n`);

  for (const session of result.sessions) {
    if (onlySession && session.session !== onlySession) continue;
    if (session.insufficientRuns) {
      process.stdout.write(`\n## ${session.session}: прогонов недостаточно (${session.runs})\n`);
      continue;
    }

    process.stdout.write(`\n## ${session.session}\n\n`);
    for (const criterion of session.criteria) {
      const comments = criterion.feedback ?? [];
      const shown = allRuns ? comments : comments.slice(0, 1);
      if (!shown.length) continue;

      process.stdout.write(
        `- [${criterion.modalScore}/${criterion.maxScore}] **${criterion.title}** ` +
          `(согласие ${criterion.agreement})\n`,
      );
      for (const comment of shown) {
        process.stdout.write(`  - ${comment}\n`);
      }
    }
  }
}
