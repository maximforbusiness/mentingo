import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { auditI18n } from "../../../../scripts/i18n/audit.mjs";

/**
 * Guards the localization contract shared by the web app, the API and the locale files.
 *
 * Every key the UI calls `t()` with, and every key the API returns as an error message,
 * has to exist in the base locale — otherwise users see a raw key instead of a sentence.
 * Full locale coverage is reported by `pnpm i18n:check` and is not enforced here.
 */
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");

describe("localization contract", () => {
  it("resolves every referenced key in the base locale", async () => {
    const report = await auditI18n({ repoRoot });

    expect(report.errors).toEqual([]);
    expect(report.stats.unresolvedWebKeys).toBe(0);
    expect(report.stats.unresolvedApiKeys).toBe(0);
  });

  it("keeps interpolation placeholders aligned with the base locale", async () => {
    const report = await auditI18n({ repoRoot });

    const mismatches = report.locales.flatMap((locale) =>
      locale.placeholderMismatches.map((mismatch) => `${locale.locale}:${mismatch.key}`),
    );

    expect(mismatches).toEqual([]);
  });

  it("provides a complete set of plural forms wherever a locale only has plural keys", async () => {
    const report = await auditI18n({ repoRoot });

    const baseGaps = report.locales
      .filter((locale) => locale.locale === report.baseLocale)
      .flatMap((locale) => locale.incompletePlurals.map((entry) => entry.base));

    expect(baseGaps).toEqual([]);
  });
});
