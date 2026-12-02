#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";

import { auditI18n } from "./audit.mjs";

/**
 * Localization audit CLI.
 *
 *   pnpm i18n:check          report everything, exit 0
 *   pnpm i18n:check --strict exit 1 when a key is unusable (missing in the base locale,
 *                            interpolation mismatch, empty value, incomplete base plural)
 *   pnpm i18n:check --all    also treat incomplete translations of other locales as failures
 */

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const flags = new Set(process.argv.slice(2));
const strict = flags.has("--strict") || flags.has("--all");
const strictAll = flags.has("--all");

const pad = (value, width) => String(value).padEnd(width);

const report = await auditI18n({ repoRoot });

console.log(
  `Localization audit — base locale "${report.baseLocale}", ${report.baseKeyCount} keys\n`,
);

console.log("Coverage");
console.log(
  `  ${pad("locale", 8)}${pad("keys", 8)}${pad("missing", 10)}${pad("extra", 8)}${pad("plurals", 10)}${pad("placeholder", 13)}${pad("untranslated", 14)}`,
);
for (const locale of report.locales) {
  console.log(
    `  ${pad(locale.locale, 8)}${pad(locale.keyCount, 8)}${pad(locale.missingCount, 10)}${pad(locale.extraCount, 8)}${pad(locale.incompletePluralCount, 10)}${pad(locale.placeholderMismatchCount, 13)}${pad(locale.untranslatedCount, 14)}`,
  );
}

console.log("\nCode contracts");
console.log(`  web t() keys:            ${report.stats.webKeyUsages}`);
console.log(`  API error keys:          ${report.stats.apiKeyUsages}`);
console.log(
  `  unresolved in ${report.baseLocale}:        ${report.stats.unresolvedKeys} (web ${report.stats.unresolvedWebKeys}, api ${report.stats.unresolvedApiKeys})`,
);
console.log(
  `  English prose in API errors: ${report.stats.apiProseMessageCount} distinct (${report.stats.apiProseOccurrences} throws, not translatable yet)`,
);

const blockingErrors = report.errors;
if (blockingErrors.length) {
  console.log(`\nErrors (${blockingErrors.length})`);
  for (const error of blockingErrors) {
    console.log(`  - [${error.code}] ${error.message}`);
    for (const source of error.sources?.slice(0, 3) ?? []) console.log(`      ${source}`);
    if (error.missingVariables?.length)
      console.log(`      missing interpolations: ${error.missingVariables.join(", ")}`);
    if (error.extraVariables?.length)
      console.log(`      unknown interpolations: ${error.extraVariables.join(", ")}`);
    if (error.missingCategories?.length)
      console.log(`      missing categories: ${error.missingCategories.join(", ")}`);
  }
} else {
  console.log("\nErrors: none");
}

const blockingWarnings = strictAll ? report.warnings : [];
if (report.warnings.length) {
  console.log(`\nWarnings (${report.warnings.length})`);
  for (const warning of report.warnings) {
    console.log(`  - [${warning.code}] ${warning.message}`);
    for (const key of warning.keys?.slice(0, 5) ?? []) console.log(`      ${key}`);
    for (const entry of warning.entries?.slice(0, 5) ?? []) {
      console.log(`      ${entry.base} missing ${entry.missing.join(", ")}`);
    }
  }
}

const failed = blockingErrors.length > 0 || blockingWarnings.length > 0;
if (failed) {
  console.log(`\nLocalization check ${strict ? "failed" : "reported problems"}.`);
  if (!strict) console.log("Re-run with --strict to fail the build on errors.");
  process.exitCode = strict ? 1 : 0;
} else {
  console.log("\nLocalization check passed.");
}
