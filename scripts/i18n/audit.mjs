import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

/**
 * Locale audit for the Mentingo monorepo.
 *
 * The product ships user-facing strings in three places that all have to agree:
 * - `apps/web/app/locales/<locale>/translation.json` holds every UI string;
 * - the web app references those keys through `t("...")`;
 * - the API answers with translation keys as error messages (`throw new X("key")`),
 *   which the web passes straight to `t()`, so every API-emitted key must exist as well.
 *
 * This module is plain ESM on purpose: the CLI (`scripts/i18n/check.mjs`) and the web
 * unit test (`apps/web/app/i18n/locales.test.ts`) share exactly the same rules.
 */

export const BASE_LOCALE = "en";

export const PLURAL_CATEGORIES = ["zero", "one", "two", "few", "many", "other"];

/** CLDR categories each locale needs for correct plurals through `Intl.PluralRules`. */
export const REQUIRED_PLURAL_CATEGORIES = {
  en: ["one", "other"],
  de: ["one", "other"],
  es: ["one", "other"],
  fr: ["one", "many", "other"],
  pl: ["one", "few", "many", "other"],
  cs: ["one", "few", "many", "other"],
  lt: ["one", "few", "many", "other"],
  ru: ["one", "few", "many", "other"],
};

const LOCALES_DIR = path.join("apps", "web", "app", "locales");
const SUPPORTED_LANGUAGES_FILE = path.join(
  "packages",
  "shared",
  "src",
  "constants",
  "languages.ts",
);
const WEB_SOURCE_DIR = path.join("apps", "web", "app");
const API_SOURCE_DIR = path.join("apps", "api", "src");
const SKIPPED_SUFFIXES = [".test.ts", ".test.tsx", ".spec.ts", ".spec.tsx", ".e2e-spec.ts"];
const SKIPPED_DIRECTORIES = new Set(["node_modules", "dist", "build", "locales"]);

/** An API error message is a translation key when it looks like `someNamespace.someMessage`. */
const TRANSLATION_KEY = /^[a-zA-Z][\w-]*(\.[\w-]+)+$/;

const WEB_KEY_USAGE = /\bt\(\s*["'`]([\w.\-:]+)["'`]/g;
const API_KEY_USAGE = /throw new [A-Za-z]*Exception\(\s*["'`]([^"'`]+)["'`]/g;
const INTERPOLATION = /\{\{\s*([\w.[\]]+)[^}]*\}\}/g;

export function flattenTranslations(value, prefix = "", out = new Map()) {
  for (const [key, child] of Object.entries(value)) {
    const composed = prefix ? `${prefix}.${key}` : key;
    if (child && typeof child === "object" && !Array.isArray(child)) {
      flattenTranslations(child, composed, out);
    } else {
      out.set(composed, child);
    }
  }
  return out;
}

function splitPluralKey(key) {
  const separator = key.lastIndexOf("_");
  if (separator === -1) return { base: key, category: null };
  const suffix = key.slice(separator + 1);
  return PLURAL_CATEGORIES.includes(suffix)
    ? { base: key.slice(0, separator), category: suffix }
    : { base: key, category: null };
}

function placeholdersOf(value) {
  if (typeof value !== "string") return new Set();
  return new Set([...value.matchAll(INTERPOLATION)].map((match) => match[1]));
}

async function* walkFiles(directory) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (SKIPPED_DIRECTORIES.has(entry.name)) continue;
      yield* walkFiles(absolute);
      continue;
    }
    if (!/\.(ts|tsx)$/.test(entry.name)) continue;
    if (SKIPPED_SUFFIXES.some((suffix) => entry.name.endsWith(suffix))) continue;
    yield absolute;
  }
}

function collectUsages(sourceText, pattern) {
  const usages = [];
  for (const match of sourceText.matchAll(pattern)) {
    const key = match[1];
    // `t(`some.namespace.${value}`)` compiled to a prefix is dynamic, not a literal key.
    if (key.endsWith(".")) continue;
    const lookahead = sourceText.slice(match.index, match.index + 260);
    usages.push({ key, usesCount: /\bcount\s*:/.test(lookahead) });
  }
  return usages;
}

/** True when the key or one of its plural forms exists, so i18next can resolve `t(key, { count })`. */
function hasResolvableKey(keys, key, usesCount) {
  if (keys.has(key)) return true;
  if (!usesCount) return false;
  return PLURAL_CATEGORIES.some((category) => keys.has(`${key}_${category}`));
}

/**
 * Reads `SUPPORTED_LANGUAGES` from the shared package: the locale files and the language
 * codes the app can select have to describe the same set, otherwise a language ships
 * unreachable or a selectable language falls back to English silently.
 */
export async function loadSupportedLanguages(repoRoot) {
  const source = await readFile(path.join(repoRoot, SUPPORTED_LANGUAGES_FILE), "utf8");
  const declaration = source.slice(source.indexOf("SUPPORTED_LANGUAGES = {"));
  const body = declaration.slice(0, declaration.indexOf("} as const"));
  const languages = new Map();

  for (const match of body.matchAll(
    /([A-Z][A-Z_]*)["']?\s*:\s*["']([a-z]{2}(?:-[A-Za-z]{2,4})?)["']/g,
  )) {
    languages.set(match[2], match[1]);
  }

  return languages;
}

export async function loadLocales(repoRoot) {
  const localesDirectory = path.join(repoRoot, LOCALES_DIR);
  const entries = await readdir(localesDirectory, { withFileTypes: true });
  const locales = new Map();
  const fileNames = new Map();

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const fileName = path.join(localesDirectory, entry.name, "translation.json");
    let raw;
    try {
      raw = await readFile(fileName, "utf8");
    } catch {
      continue;
    }
    locales.set(entry.name, flattenTranslations(JSON.parse(raw)));
    fileNames.set(entry.name, path.relative(repoRoot, fileName));
  }

  return { locales, fileNames };
}

export async function auditI18n({ repoRoot }) {
  const { locales, fileNames } = await loadLocales(repoRoot);
  const availableLocales = [...locales.keys()].sort();
  if (!locales.has(BASE_LOCALE)) {
    throw new Error(
      `Base locale "${BASE_LOCALE}" not found. Available: ${availableLocales.join(", ")}`,
    );
  }

  const supportedLanguages = await loadSupportedLanguages(repoRoot);
  const baseKeys = locales.get(BASE_LOCALE);
  const results = [];
  const errors = [];
  const warnings = [];

  for (const locale of availableLocales) {
    const keys = locales.get(locale);
    const missing = [...baseKeys.keys()].filter((key) => !keys.has(key));
    const requiredCategoriesForLocale =
      REQUIRED_PLURAL_CATEGORIES[locale] ?? REQUIRED_PLURAL_CATEGORIES[BASE_LOCALE];
    const extra = [...keys.keys()].filter((key) => {
      if (baseKeys.has(key)) return false;
      const { base, category } = splitPluralKey(key);
      // `key_few` exists only because this locale needs that category for a known plural base.
      return !(
        category &&
        requiredCategoriesForLocale.includes(category) &&
        baseKeys.has(`${base}_one`)
      );
    });
    // Empty values only matter where the base locale defines the key; elsewhere the key is an orphan.
    const empty = [...keys.entries()].filter(([key, value]) => value === "" && baseKeys.has(key));
    const identical = [...keys.entries()].filter(
      ([key, value]) =>
        locale !== BASE_LOCALE && typeof value === "string" && value === baseKeys.get(key),
    );

    const pluralBases = new Map();
    for (const key of keys.keys()) {
      const { base, category } = splitPluralKey(key);
      if (!category) continue;
      if (!pluralBases.has(base)) pluralBases.set(base, new Set());
      pluralBases.get(base).add(category);
    }
    const requiredCategories =
      REQUIRED_PLURAL_CATEGORIES[locale] ?? REQUIRED_PLURAL_CATEGORIES[BASE_LOCALE];
    // A base key without any plural suffix already resolves every count, so only suffix-only
    // entries need the full set of CLDR categories for the locale.
    const incompletePlurals = [...pluralBases.entries()]
      .filter(([base]) => !keys.has(base))
      .map(([base, categories]) => ({
        base,
        missing: requiredCategories.filter((category) => !categories.has(category)),
      }))
      .filter((entry) => entry.missing.length > 0);

    const placeholderMismatches = [];
    for (const [key, value] of keys) {
      const baseValue = baseKeys.get(key);
      if (baseValue === undefined) continue;
      const expected = placeholdersOf(baseValue);
      const actual = placeholdersOf(value);
      const { base, category } = splitPluralKey(key);
      // Plural translations may use any placeholder that appears in one of the base forms:
      // Russian needs {{count}} in the singular form while English hardcodes "1 user".
      const allowed = category
        ? new Set(
            PLURAL_CATEGORIES.flatMap((sibling) => [
              ...placeholdersOf(baseKeys.get(`${base}_${sibling}`)),
            ]),
          )
        : expected;
      const missingVariables = [...expected].filter((name) => !actual.has(name));
      const extraVariables = [...actual].filter(
        (name) => !expected.has(name) && !allowed.has(name),
      );
      if (missingVariables.length || extraVariables.length) {
        placeholderMismatches.push({ key, missingVariables, extraVariables });
      }
    }

    for (const entry of empty) {
      errors.push({
        code: "empty-translation",
        message: `${locale}:${entry[0]} has an empty value`,
        locale,
        key: entry[0],
      });
    }

    for (const mismatch of placeholderMismatches) {
      errors.push({
        code: "placeholder-mismatch",
        message: `${locale}:${mismatch.key} interpolation differs from ${BASE_LOCALE}`,
        locale,
        key: mismatch.key,
        missingVariables: mismatch.missingVariables,
        extraVariables: mismatch.extraVariables,
      });
    }

    if (locale === BASE_LOCALE && incompletePlurals.length) {
      for (const entry of incompletePlurals) {
        errors.push({
          code: "base-plural-incomplete",
          message: `${BASE_LOCALE}:${entry.base} lacks plural categories ${entry.missing.join(", ")}`,
          locale,
          key: entry.base,
          missingCategories: entry.missing,
        });
      }
    } else if (incompletePlurals.length) {
      warnings.push({
        code: "plural-incomplete",
        message: `${locale}: ${incompletePlurals.length} plural entries fall back to ${BASE_LOCALE}`,
        locale,
        count: incompletePlurals.length,
        entries: incompletePlurals,
      });
    }

    if (missing.length) {
      warnings.push({
        code: "locale-incomplete",
        message: `${locale}: ${missing.length} keys missing (falls back to ${BASE_LOCALE})`,
        locale,
        count: missing.length,
        keys: missing,
      });
    }
    if (extra.length) {
      warnings.push({
        code: "locale-extra-keys",
        message: `${locale}: ${extra.length} keys not present in ${BASE_LOCALE}`,
        locale,
        count: extra.length,
        keys: extra,
      });
    }
    if (identical.length) {
      warnings.push({
        code: "untranslated",
        message: `${locale}: ${identical.length} values identical to ${BASE_LOCALE}`,
        locale,
        count: identical.length,
      });
    }

    results.push({
      locale,
      file: fileNames.get(locale),
      keyCount: keys.size,
      missingCount: missing.length,
      extraCount: extra.length,
      emptyCount: empty.length,
      untranslatedCount: identical.length,
      incompletePluralCount: locale === BASE_LOCALE ? 0 : incompletePlurals.length,
      placeholderMismatchCount: placeholderMismatches.length,
      missingKeys: missing,
      extraKeys: extra,
      placeholderMismatches,
      incompletePlurals,
    });
  }

  const webUsages = new Map();
  for await (const file of walkFiles(path.join(repoRoot, WEB_SOURCE_DIR))) {
    const sourceText = await readFile(file, "utf8");
    for (const usage of collectUsages(sourceText, WEB_KEY_USAGE)) {
      const entry = webUsages.get(usage.key) ?? {
        key: usage.key,
        usesCount: false,
        sources: new Set(),
      };
      entry.usesCount ||= usage.usesCount;
      entry.sources.add(path.relative(repoRoot, file));
      webUsages.set(usage.key, entry);
    }
  }

  const apiUsages = new Map();
  const apiProseMessages = new Set();
  let apiProseOccurrences = 0;
  for await (const file of walkFiles(path.join(repoRoot, API_SOURCE_DIR))) {
    const sourceText = await readFile(file, "utf8");
    for (const usage of collectUsages(sourceText, API_KEY_USAGE)) {
      if (!TRANSLATION_KEY.test(usage.key)) {
        // English prose returned to the client verbatim: visible, but not translatable yet.
        apiProseMessages.add(usage.key);
        apiProseOccurrences += 1;
        continue;
      }
      const entry = apiUsages.get(usage.key) ?? {
        key: usage.key,
        usesCount: false,
        sources: new Set(),
      };
      entry.sources.add(path.relative(repoRoot, file));
      apiUsages.set(usage.key, entry);
    }
  }

  for (const locale of availableLocales) {
    if (supportedLanguages.has(locale)) continue;
    errors.push({
      code: "locale-not-supported",
      message: `${locale} has a translation file but is missing from SUPPORTED_LANGUAGES`,
      locale,
      key: locale,
      sources: [fileNames.get(locale)].filter(Boolean),
    });
  }

  for (const language of supportedLanguages.keys()) {
    if (locales.has(language)) continue;
    errors.push({
      code: "locale-file-missing",
      message: `${language} is part of SUPPORTED_LANGUAGES but has no translation file`,
      locale: language,
      key: language,
      sources: [path.join(LOCALES_DIR, language, "translation.json")],
    });
  }

  const unresolved = [];
  for (const [origin, usages] of [
    ["web", webUsages],
    ["api", apiUsages],
  ]) {
    for (const usage of usages.values()) {
      if (hasResolvableKey(baseKeys, usage.key, usage.usesCount)) continue;
      const detail = {
        code: `${origin}-key-missing-in-base`,
        origin,
        key: usage.key,
        sources: [...usage.sources].sort(),
      };
      unresolved.push(detail);
      errors.push({
        code: `${origin}-key-missing-in-base`,
        message: `${origin} references ${usage.key}, which ${BASE_LOCALE} does not define`,
        locale: BASE_LOCALE,
        key: usage.key,
        sources: detail.sources,
      });
    }
  }

  return {
    baseLocale: BASE_LOCALE,
    availableLocales,
    baseKeyCount: baseKeys.size,
    baseKeys,
    supportedLanguages: [...supportedLanguages.keys()].sort(),
    locales: results,
    errors,
    warnings,
    stats: {
      webKeyUsages: webUsages.size,
      apiKeyUsages: apiUsages.size,
      unresolvedKeys: unresolved.length,
      unresolvedWebKeys: unresolved.filter((entry) => entry.origin === "web").length,
      unresolvedApiKeys: unresolved.filter((entry) => entry.origin === "api").length,
      apiProseMessageCount: apiProseMessages.size,
      apiProseOccurrences,
    },
  };
}
