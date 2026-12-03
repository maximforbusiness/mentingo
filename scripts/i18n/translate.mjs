#!/usr/bin/env node
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { auditI18n, flattenTranslations } from "./audit.mjs";
import { complete, DEFAULT_MODEL, parseJsonPayload, resolveModel } from "./llm.mjs";

/**
 * Locale translation tool.
 *
 * Translates the missing values of one locale with many small model requests, so a full language
 * can be produced without a single giant prompt:
 *
 *   node scripts/i18n/translate.mjs --locale ru                       # whole UI dictionary
 *   node scripts/i18n/translate.mjs --locale ru --limit 3             # first three batches only
 *   node scripts/i18n/translate.mjs --locale ru --keys common.button.save
 *   node scripts/i18n/translate.mjs --locale ru --ts                  # per-language maps in TS code
 *
 * Every batch is validated (keys, placeholders, non-empty, no echo) before it is written, and the
 * target file is saved after each batch, so an interrupted run simply continues next time.
 */

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

const GLOSSARY = {
  course: "курс",
  chapter: "глава",
  lesson: "урок",
  quiz: "тест",
  "learning path": "программа развития",
  announcement: "объявление",
  certificate: "сертификат",
  student: "учащийся",
  learner: "учащийся",
  group: "группа",
  news: "новости",
  dashboard: "главная",
  report: "отчёт",
  attempt: "попытка",
  streak: "серия",
  badge: "значок",
  score: "балл",
  deadline: "срок",
  tenant: "организация",
  "live training": "вебинар",
  "self-paced": "самостоятельный",
};

const KEEP_AS_IS = [
  "Mentingo",
  "LiveKit",
  "SCORM",
  "Stripe",
  "Bunny",
  "Sentry",
  "PostHog",
  "AI Mentor",
  "AI Judge",
  "XP",
  "SSO",
  "API",
  "CSV",
  "PDF",
  "URL",
  "ID",
  "email",
  "Google",
  "Microsoft",
  "Slack",
  "Entra ID",
  "Zoom",
  "Markdown",
];

const LOCALE_NAMES = {
  ru: "Russian",
  en: "English",
  pl: "Polish",
  de: "German",
  es: "Spanish",
  fr: "French",
  lt: "Lithuanian",
  cs: "Czech",
};

const TONE_RULES = {
  ru: [
    "Use neutral professional Russian, address the user as «вы» (lowercase), and avoid gendered past-tense forms.",
    "Button, menu and action labels are imperative infinitives: «Сохранить», «Удалить», «Добавить».",
    "Russian needs plural forms: one (1, 21, 31…), few (2-4, 22-24…), many (5-20, 25-30…), other (fractions).",
  ],
};

const PLURAL_CATEGORIES = {
  ru: ["one", "few", "many", "other"],
  en: ["one", "other"],
  pl: ["one", "few", "many", "other"],
  cs: ["one", "few", "many", "other"],
  lt: ["one", "few", "many", "other"],
  fr: ["one", "many", "other"],
  de: ["one", "other"],
  es: ["one", "other"],
};

const PLURAL_SUFFIX = /^(.*)_(zero|one|two|few|many|other)$/;
const PLACEHOLDER = /\{\{\s*([\w.[\]]+)\s*\}\}/g;

function parseArgs(argv) {
  const options = {
    locale: "ru",
    source: "en",
    model: DEFAULT_MODEL,
    fallbackModel: undefined,
    provider: undefined,
    batchSize: 20,
    pluralBatchSize: 8,
    concurrency: 3,
    limit: Number.POSITIVE_INFINITY,
    keys: [],
    force: false,
    dryRun: false,
    ts: false,
    files: [],
    maxAttempts: 3,
    quiet: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const next = () => argv[(index += 1)];
    if (arg === "--locale") options.locale = next();
    else if (arg === "--source") options.source = next();
    else if (arg === "--model") options.model = next();
    else if (arg === "--provider") options.provider = next();
    else if (arg === "--fallback-model") options.fallbackModel = next();
    else if (arg === "--batch-size") options.batchSize = Number(next());
    else if (arg === "--plural-batch-size") options.pluralBatchSize = Number(next());
    else if (arg === "--concurrency") options.concurrency = Number(next());
    else if (arg === "--limit") options.limit = Number(next());
    else if (arg === "--keys")
      options.keys = next()
        .split(",")
        .map((key) => key.trim())
        .filter(Boolean);
    else if (arg === "--force") options.force = true;
    else if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--ts") options.ts = true;
    else if (arg === "--files")
      options.files = next()
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean);
    else if (arg === "--max-attempts") options.maxAttempts = Number(next());
    else if (arg === "--quiet") options.quiet = true;
  }

  return options;
}

const options = parseArgs(process.argv.slice(2));
const targetLanguage = LOCALE_NAMES[options.locale] ?? options.locale;
const categories = PLURAL_CATEGORIES[options.locale] ?? ["one", "other"];

const log = (...args) => {
  if (!options.quiet) console.log(...args);
};

function placeholdersOf(value) {
  return new Set([...String(value).matchAll(PLACEHOLDER)].map((match) => match[1]));
}

function sameSet(left, right) {
  return left.size === right.size && [...left].every((value) => right.has(value));
}

const KEEP_AS_IS_NORMALIZED = new Set(KEEP_AS_IS.map((name) => name.toLowerCase()));

/** Short labels, brand names, acronyms and tokens legitimately stay identical or Latin. */
function looksTranslatable(value) {
  const plain = String(value).trim();
  if (KEEP_AS_IS_NORMALIZED.has(plain.toLowerCase())) return false;
  if (
    /^[A-Za-z]+$/.test(plain) &&
    /^[A-Z]/.test(plain) &&
    plain.length <= 12 &&
    !/^(Close|Save|Cancel|Delete|Edit|Next|Back|Done|Search|Filter|All|New|Copy|View|Open|Yes|No|Add|Remove|Show|Hide)$/i.test(
      plain,
    )
  ) {
    // Single capitalized words are usually brand or product names ("Google", "Mentingo").
    const lower = plain.toLowerCase();
    if (
      [
        "google",
        "microsoft",
        "slack",
        "zoom",
        "mentingo",
        "livekit",
        "scorm",
        "stripe",
        "bunny",
      ].some((name) => lower === name)
    )
      return false;
  }

  const stripped = String(value)
    .replace(PLACEHOLDER, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}]/gu, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .trim();

  const words = stripped.split(/\s+/).filter((word) => /[\p{L}]{2,}/u.test(word));
  if (words.length >= 3) return true;
  return (
    words.length >= 1 && /[a-z]{3,}/.test(stripped) && !/^[A-Z0-9\s._\-/&+#%]+$/.test(stripped)
  );
}

function cacheFile() {
  const directory = path.join(repoRoot, "node_modules", ".cache", "i18n");
  mkdirSync(directory, { recursive: true });
  return path.join(directory, `cache-${options.locale}.json`);
}

function loadCache() {
  const file = cacheFile();
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return {};
  }
}

const cache = loadCache();
let cacheDirty = false;

function cacheKey(text) {
  return createHash("sha1").update(text).digest("hex").slice(0, 16);
}

function saveCache() {
  if (!cacheDirty) return;
  writeFileSync(cacheFile(), JSON.stringify(cache, null, 0));
  cacheDirty = false;
}

function setByPath(target, key, value) {
  const parts = key.split(".");
  let node = target;
  for (const part of parts.slice(0, -1)) {
    if (typeof node[part] !== "object" || node[part] === null || Array.isArray(node[part])) {
      node[part] = {};
    }
    node = node[part];
  }
  node[parts.at(-1)] = value;
}

function getByPath(target, key) {
  let node = target;
  for (const part of key.split(".")) {
    if (typeof node !== "object" || node === null) return undefined;
    node = node[part];
  }
  return node;
}

function systemPrompt({ plural }) {
  const rules = [
    `You localize the interface of a learning management system (LMS) into ${targetLanguage}.`,
    "Translate only the values; never change, invent or drop keys.",
    "Answer with JSON only, no prose and no code fences.",
    "Preserve exactly: {{placeholders}}, HTML tags, markdown, emoji, URLs, e-mail addresses, file extensions and numbers formatting.",
    "Never translate tokens that are already Russian, code-like identifiers, or the keep-as-is list.",
    ...(TONE_RULES[options.locale] ?? []),
    `Keep-as-is (product and technology names): ${KEEP_AS_IS.join(", ")}.`,
    `Glossary (use consistently): ${Object.entries(GLOSSARY)
      .map(([term, translation]) => `${term} → ${translation}`)
      .join("; ")}.`,
  ];

  if (plural) {
    rules.push(
      `Each item is a plural entry: translate it into all Russian CLDR categories (${categories.join(", ")}) for the same key, keeping {{count}} and the sentence structure natural for each number.`,
      'Answer shape: {"items":[{"k":"<key>","one":"…","few":"…","many":"…","other":"…"}]}.',
    );
  } else {
    rules.push('Answer shape: {"items":[{"k":"<key>","v":"<translation>"}]}.');
  }

  return rules.join("\n");
}

function validateSimple(sourceItems, payload, { lastAttempt = false } = {}) {
  const items = Array.isArray(payload?.items) ? payload.items : [];
  const byKey = new Map(items.map((item) => [item?.k, item?.v]));
  const errors = [];
  const accepted = new Map();

  for (const source of sourceItems) {
    const value = byKey.get(source.k);
    if (typeof value !== "string" || !value.trim()) {
      errors.push(`${source.k}: missing or empty translation`);
      continue;
    }
    if (!sameSet(placeholdersOf(source.v), placeholdersOf(value))) {
      errors.push(
        `${source.k}: placeholders differ (expected ${[...placeholdersOf(source.v)].join(", ") || "none"}, got ${[...placeholdersOf(value)].join(", ") || "none"})`,
      );
      continue;
    }
    if (value.trim() === source.v.trim() && looksTranslatable(source.v)) {
      // Labels such as "Email" or "AI Mentor" legitimately keep their English form: nudge the
      // model once, then accept the answer instead of leaving a hole in the locale.
      if (!lastAttempt) {
        errors.push(`${source.k}: translation equals the source text`);
        continue;
      }
    }
    if (
      options.locale === "ru" &&
      !lastAttempt &&
      !/[\u0400-\u04FF]/.test(value) &&
      looksTranslatable(source.v)
    ) {
      // Environment keys, sample file names and URLs stay Latin; retry once, then keep the answer.
      errors.push(`${source.k}: translation has no Russian text`);
      continue;
    }
    accepted.set(source.k, value.trim());
  }

  return { accepted, errors };
}

function validatePlural(sourceItems, payload, { lastAttempt = false } = {}) {
  const items = Array.isArray(payload?.items) ? payload.items : [];
  const byKey = new Map(items.map((item) => [item.k, item]));
  const errors = [];
  const accepted = new Map();

  for (const source of sourceItems) {
    const item = byKey.get(source.k);
    if (!item) {
      errors.push(`${source.k}: missing plural entry`);
      continue;
    }
    const fallbackForm =
      source.forms.other ?? source.forms.one ?? Object.values(source.forms)[0] ?? "";
    const forms = {};
    let broken = false;
    for (const category of categories) {
      const value = item[category];
      if (typeof value !== "string" || !value.trim()) {
        errors.push(`${source.k}: missing plural category "${category}"`);
        broken = true;
        break;
      }
      // Every placeholder of the matching source form has to survive; the model may add
      // `{{count}}` to the singular form, which is harmless.
      const required = placeholdersOf(source.forms[category] ?? fallbackForm);
      const dropped = [...required].filter((name) => !placeholdersOf(value).has(name));
      if (dropped.length) {
        errors.push(`${source.k}: dropped placeholders ${dropped.join(", ")} in "${category}"`);
        broken = true;
        break;
      }
      forms[category] = value.trim();
    }
    if (broken) continue;
    if (
      options.locale === "ru" &&
      !lastAttempt &&
      !Object.values(forms).some((value) => /[\u0400-\u04FF]/.test(value))
    ) {
      errors.push(`${source.k}: plural entry has no Russian text`);
      continue;
    }
    accepted.set(source.k, forms);
  }

  return { accepted, errors };
}

async function requestBatch({ model, items, plural, attempt = 1 }) {
  const userPrompt = plural
    ? JSON.stringify({ items: items.map((item) => ({ k: item.k, ...item.forms })) })
    : JSON.stringify({ items: items.map((item) => ({ k: item.k, v: item.v })) });

  const messages = [
    { role: "system", content: systemPrompt({ plural }) },
    { role: "user", content: userPrompt },
  ];

  const startedAt = Date.now();
  const { content, usage } = await complete({
    endpoint: model.baseUrl,
    apiKey: model.apiKey,
    model: model.model,
    messages,
  });
  const payload = parseJsonPayload(content);
  const lastAttempt = attempt >= options.maxAttempts;
  const validation = plural
    ? validatePlural(items, payload, { lastAttempt })
    : validateSimple(items, payload, { lastAttempt });

  return {
    ...validation,
    durationMs: Date.now() - startedAt,
    usage,
    attempt,
  };
}

async function translateUnits({ modelPool, units, plural, stats }) {
  // Cache hits first: repeated UI strings ("Save", "Cancel") are requested once per run.
  const pending = [];
  for (const unit of units) {
    const cached = cache[cacheKey(plural ? JSON.stringify(unit.forms) : unit.v)];
    if (cached && !options.force) {
      stats.cached += 1;
      unit.result = cached;
      continue;
    }
    pending.push(unit);
  }

  let queue = pending;
  let attempt = 1;

  while (queue.length && attempt <= options.maxAttempts) {
    let result;
    try {
      // Rotate through the pool: a fallback model absorbs gateway errors of the preferred one.
      const activeModel = modelPool[(attempt - 1) % modelPool.length];
      result = await requestBatch({ model: activeModel, items: queue, plural, attempt });
    } catch (error) {
      // Gateway errors, timeouts and truncated JSON all land here: retry the same items.
      result = {
        accepted: new Map(),
        errors: [`request failed: ${error.message}`],
        durationMs: 0,
        usage: {},
      };
    }
    stats.requests += 1;
    stats.promptTokens += result.usage?.prompt_tokens ?? 0;
    stats.completionTokens += result.usage?.completion_tokens ?? 0;
    stats.durationMs += result.durationMs;

    for (const [key, value] of result.accepted) {
      const unit = queue.find((entry) => entry.k === key);
      if (!unit) continue;
      unit.result = value;
      cache[cacheKey(plural ? JSON.stringify(unit.forms) : unit.v)] = value;
      cacheDirty = true;
    }

    if (result.errors.length) {
      const stillPending = queue.filter((unit) => !unit.result);
      if (attempt === options.maxAttempts && stillPending.length > 1) {
        // A batch that keeps failing is more likely too large than entirely wrong: split it.
        const middle = Math.ceil(stillPending.length / 2);
        log(`    splitting ${stillPending.length} rejected items into halves`);
        await translateUnits({ modelPool, units: stillPending.slice(0, middle), plural, stats });
        queue = stillPending.slice(middle);
        attempt = 1;
        continue;
      }
      if (attempt === options.maxAttempts) {
        for (const unit of stillPending) stats.failed.push({ key: unit.k, errors: result.errors });
        queue = [];
        break;
      }
      log(
        `    ${stillPending.length} item(s) rejected, retry ${attempt + 1}/${options.maxAttempts}: ${result.errors.slice(0, 3).join("; ")}`,
      );
      queue = stillPending;
      attempt += 1;
      continue;
    }

    queue = [];
  }

  return units;
}

async function runPool(tasks, concurrency) {
  const executing = new Set();
  for (const task of tasks) {
    const promise = Promise.resolve()
      .then(task)
      .finally(() => executing.delete(promise));
    executing.add(promise);
    if (executing.size >= concurrency) {
      await Promise.race(executing);
    }
  }
  await Promise.all(executing);
}

async function translateLocale(options, modelPool) {
  const localesDirectory = path.join(repoRoot, "apps", "web", "app", "locales");
  const sourceFile = path.join(localesDirectory, options.source, "translation.json");
  const targetFile = path.join(localesDirectory, options.locale, "translation.json");

  const source = JSON.parse(readFileSync(sourceFile, "utf8"));
  const target = existsSync(targetFile) ? JSON.parse(readFileSync(targetFile, "utf8")) : {};
  const sourceFlat = flattenTranslations(source);
  const targetFlat = flattenTranslations(target);

  const pluralUnits = new Map();
  const simpleUnits = [];

  for (const [key, value] of sourceFlat) {
    if (typeof value !== "string") continue;
    const plural = PLURAL_SUFFIX.exec(key);
    // `--keys` matches the plural base, so `t("x", { count })` can be retried as a whole entry.
    const filterKey = plural ? plural[1] : key;
    if (
      options.keys.length &&
      !options.keys.some((wanted) => filterKey === wanted || filterKey.startsWith(`${wanted}.`))
    ) {
      continue;
    }
    if (plural) {
      const [, base, category] = plural;
      const entry = pluralUnits.get(base) ?? { k: base, forms: {} };
      entry.forms[category] = value;
      pluralUnits.set(base, entry);
      continue;
    }
    simpleUnits.push({ k: key, v: value });
  }

  const isPluralDone = (base) =>
    categories.every((category) => typeof targetFlat.get(`${base}_${category}`) === "string");
  const isDone = (key) =>
    typeof targetFlat.get(key) === "string" && String(targetFlat.get(key)).trim() !== "";

  const todoSimple = simpleUnits.filter((unit) => options.force || !isDone(unit.k));
  const todoPlural = [...pluralUnits.values()].filter(
    (unit) => options.force || !isPluralDone(unit.k),
  );

  log(`Locale ${options.locale}: ${sourceFlat.size} source keys`);
  log(
    `  to translate: ${todoSimple.length} strings, ${todoPlural.length} plural entries (${categories.join("/")})`,
  );
  log(`  already present: ${sourceFlat.size - todoSimple.length - todoPlural.length}`);

  if (options.dryRun) return;

  const stats = {
    cached: 0,
    requests: 0,
    promptTokens: 0,
    completionTokens: 0,
    durationMs: 0,
    failed: [],
  };

  const simpleBatches = [];
  for (let index = 0; index < todoSimple.length; index += options.batchSize) {
    simpleBatches.push(todoSimple.slice(index, index + options.batchSize));
  }
  const pluralBatches = [];
  for (let index = 0; index < todoPlural.length; index += options.pluralBatchSize) {
    pluralBatches.push(todoPlural.slice(index, index + options.pluralBatchSize));
  }

  const batches = [
    ...simpleBatches.map((units) => ({ units, plural: false })),
    ...pluralBatches.map((units) => ({ units, plural: true })),
  ].slice(0, options.limit);

  log(
    `  batches: ${batches.length} (batch size ${options.batchSize}, concurrency ${options.concurrency})`,
  );

  const flush = () => {
    for (const batch of batches) {
      for (const unit of batch.units) {
        if (!unit.result) continue;
        if (batch.plural) {
          for (const [category, value] of Object.entries(unit.result)) {
            setByPath(target, `${unit.k}_${category}`, value);
          }
        } else {
          setByPath(target, unit.k, unit.result);
        }
      }
    }
    const temporary = `${targetFile}.tmp`;
    writeFileSync(temporary, `${JSON.stringify(target, null, 2)}\n`);
    renameSync(temporary, targetFile);
    saveCache();
  };

  let completed = 0;
  let written = Promise.resolve();
  const startedAt = Date.now();

  // Persist after every batch: an interrupted run keeps everything translated so far.
  const persist = () => {
    written = written
      .then(() => flush())
      .catch((error) => console.error("Could not write locale:", error.message));
    return written;
  };

  await runPool(
    batches.map((batch) => async () => {
      const batchStartedAt = Date.now();
      await translateUnits({ modelPool, units: batch.units, plural: batch.plural, stats });
      await persist();
      completed += 1;
      const done = batch.units.filter((unit) => unit.result).length;
      log(
        `  [${completed}/${batches.length}] +${done}/${batch.units.length} ${batch.plural ? "plural " : ""}in ${Math.round((Date.now() - batchStartedAt) / 100) / 10}s · cache ${stats.cached} · failed ${stats.failed.length} · ${Math.round((Date.now() - startedAt) / 1000)}s total`,
      );
    }),
    options.concurrency,
  );

  await persist();

  const translated = batches.reduce(
    (sum, batch) => sum + batch.units.filter((unit) => unit.result).length,
    0,
  );
  log(
    `\nDone: ${translated} units translated, ${stats.cached} from cache, ${stats.failed.length} failed`,
  );
  log(
    `Requests: ${stats.requests}, tokens: ${stats.promptTokens} prompt / ${stats.completionTokens} completion`,
  );
  if (stats.requests) {
    log(`Average request: ${Math.round(stats.durationMs / stats.requests / 100) / 10}s`);
  }
  if (stats.failed.length) {
    const failuresFile = path.join(
      repoRoot,
      "node_modules",
      ".cache",
      "i18n",
      `failures-${options.locale}.json`,
    );
    writeFileSync(failuresFile, JSON.stringify(stats.failed, null, 2));
    log(`Failures written to ${path.relative(repoRoot, failuresFile)}`);
    for (const failure of stats.failed.slice(0, 10)) {
      log(`  - ${failure.key}: ${failure.errors[0]}`);
    }
  }
}

async function main() {
  const primary = resolveModel({ model: options.model, provider: options.provider });
  const modelPool = [primary];
  if (options.fallbackModel) {
    modelPool.push(resolveModel({ model: options.fallbackModel }));
  }
  log(
    `Model: ${modelPool.map((entry) => `${entry.model} via ${entry.provider}`).join(" → fallback ")}`,
  );

  if (options.ts) {
    const { translateTypeScriptMaps } = await import("./translate-ts.mjs");
    await translateTypeScriptMaps({ repoRoot, model: primary, options });
    return;
  }

  await translateLocale(options, modelPool);
}

main().catch((error) => {
  console.error("Translation failed:", error.message);
  process.exitCode = 1;
});
