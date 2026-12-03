import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

import { complete, parseJsonPayload } from "./llm.mjs";

/**
 * Translates the per-language maps that live in TypeScript code.
 *
 * The API and the web app keep email copy, automation catalog entries and certificate/report
 * labels as `Record<SupportedLanguages, …>` literals, so adding a language to
 * `SUPPORTED_LANGUAGES` makes the compiler demand one more property in every such map.
 *
 * This mode finds those literals, takes the English one as the source, translates only its string
 * literals with the same small-request strategy as the JSON mode, and inserts the new property
 * with matching indentation — never rewriting the rest of the file.
 */

const require = createRequire(import.meta.url);
const ts = require("typescript");

const SKIPPED_SUFFIXES = [".d.ts"];
const SKIPPED_DIRECTORIES = new Set(["node_modules", "dist", "build"]);
const MIN_LANGUAGE_PROPERTIES = 4;

const LANGUAGE_NAMES = new Set(["en", "pl", "de", "lt", "cs", "es", "fr", "ru"]);

/** Options for this run, set once by `translateTypeScriptMaps` and read by the helpers below. */
const options = {
  locale: "ru",
  source: "en",
  batchSize: 40,
  concurrency: 4,
  dryRun: false,
  files: [],
};

function* walkFiles(directory) {
  let entries;
  try {
    entries = readdirSync(directory, { withFileTypes: true });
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

function languageOfProperty(property) {
  if (!ts.isPropertyAssignment(property)) return undefined;
  const { name } = property;

  if (ts.isComputedPropertyName(name)) {
    const text = name.expression.getText();
    const match = /SUPPORTED_LANGUAGES\.([A-Z_]+)/.exec(text);
    if (match) return match[1].toLowerCase();
    const literal = /^\s*["']([a-z]{2})["']\s*$/.exec(text);
    return literal?.[1];
  }

  if (ts.isIdentifier(name) && LANGUAGE_NAMES.has(name.text)) return name.text;
  if (ts.isStringLiteral(name) && LANGUAGE_NAMES.has(name.text)) return name.text;
  return undefined;
}

/**
 * Collects translatable text pieces. Template literals are converted to a pseudo string where
 * `${expression}` becomes `{{pN}}`: the model then sees the whole sentence (word order matters)
 * while the expressions themselves stay untouched and are restored afterwards.
 */
function stringLiteralsIn(node, { editable = true } = {}) {
  const units = [];
  const visit = (current) => {
    if (ts.isStringLiteral(current) || ts.isNoSubstitutionTemplateLiteral(current)) {
      // Literals inside a `${…}` expression are translated, but the template edit covers their
      // range, so they must not produce edits of their own.
      units.push({ node: current, kind: "literal", text: current.text, editable });
      return;
    }
    if (ts.isTemplateExpression(current)) {
      const expressions = [];
      let pseudo = current.head.text;
      current.templateSpans.forEach((span, index) => {
        expressions.push(span.expression.getText());
        pseudo += `{{p${index}}}${span.literal.text}`;
      });
      units.push({ node: current, kind: "template", text: pseudo, expressions });
      // The expressions may embed their own literals (ternaries, defaults): collect those too,
      // they are translated separately and spliced back into the expression text.
      for (const span of current.templateSpans) {
        units.push(...stringLiteralsIn(span.expression, { editable: false }));
      }
      return;
    }
    ts.forEachChild(current, visit);
  };
  visit(node);
  return units;
}

/** Replaces the string literals inside an expression with their translations. */
function translateExpressionText(node, translations) {
  const edits = [];
  const visit = (current) => {
    if (ts.isStringLiteral(current) || ts.isNoSubstitutionTemplateLiteral(current)) {
      const translation = translations.get(current.text);
      if (translation !== undefined) {
        edits.push({
          start: current.getStart(),
          end: current.getEnd(),
          text: JSON.stringify(translation),
        });
      }
      return;
    }
    if (ts.isTemplateExpression(current)) return;
    ts.forEachChild(current, visit);
  };
  visit(node);

  if (!edits.length) return node.getText();
  edits.sort((left, right) => right.start - left.start);
  const base = node.getStart();
  let text = node.getText();
  for (const edit of edits) {
    text = text.slice(0, edit.start - base) + edit.text + text.slice(edit.end - base);
  }
  return text;
}

/** Turns a translated pseudo string back into a template literal with the translated expressions. */
function restoreTemplate(translated, expressions) {
  const withExpressions = translated.replace(/\{\{\s*p(\d+)\s*\}\}/g, (_match, index) => {
    const expression = expressions[Number(index)];
    return expression === undefined ? "" : `\${${expression}}`;
  });
  return `\`${withExpressions.replace(/`/g, "\\`")}\``;
}

function collectMaps(fileName, sourceText) {
  const sourceFile = ts.createSourceFile(fileName, sourceText, ts.ScriptTarget.Latest, true);
  const maps = [];

  const visit = (node) => {
    if (ts.isObjectLiteralExpression(node)) {
      const byLanguage = new Map();
      for (const property of node.properties) {
        const language = languageOfProperty(property);
        if (language) byLanguage.set(language, property);
      }
      const hasTarget = byLanguage.has(options.locale);
      if (!hasTarget && byLanguage.size >= MIN_LANGUAGE_PROPERTIES) {
        maps.push({ object: node, byLanguage });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);

  return { sourceFile, maps };
}

function buildInsertion({ sourceText, property, translatedSource, style }) {
  const propertyStart = property.getStart();
  const lineStart = sourceText.lastIndexOf("\n", propertyStart - 1) + 1;
  const indent = sourceText.slice(lineStart, propertyStart);
  const usesComputedKeys = style.computed;
  const name = usesComputedKeys ? "[SUPPORTED_LANGUAGES.RU]" : "ru";
  // Insert before the source property: the existing commas and line breaks stay untouched.
  return { position: propertyStart, text: `${name}: ${translatedSource},\n${indent}` };
}

function translateSource(referenceNode, translations) {
  const sourceText = referenceNode.getSourceFile().text;
  const literals = stringLiteralsIn(referenceNode);
  const edits = [];

  for (const unit of literals) {
    if (unit.editable === false) continue;
    const translation = translations.get(unit.text);
    if (translation === undefined) continue;
    edits.push({
      start: unit.node.getStart(),
      end: unit.node.getEnd(),
      text:
        unit.kind === "template"
          ? restoreTemplate(
              translation,
              unit.node.templateSpans.map((span) =>
                translateExpressionText(span.expression, translations),
              ),
            )
          : JSON.stringify(translation),
    });
  }

  edits.sort((left, right) => right.start - left.start);
  let text = referenceNode.getText();
  const base = referenceNode.getStart();
  for (const edit of edits) {
    text = text.slice(0, edit.start - base) + edit.text + text.slice(edit.end - base);
  }
  return text;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function translateStrings({ strings, endpoint, model, apiKey, cache, stats, attempts = 4 }) {
  const pending = [];
  for (const text of strings) {
    const cached = cache[createHash("sha1").update(text).digest("hex")];
    if (cached === undefined) {
      pending.push(text);
      continue;
    }
    stats.translated.set(text, cached);
  }

  for (let index = 0; index < pending.length; index += options.batchSize) {
    let batch = pending.slice(index, index + options.batchSize);
    let attempt = 1;

    while (batch.length && attempt <= attempts) {
      const prompt = {
        items: batch.map((text) => ({ v: text })),
      };
      const messages = [
        {
          role: "system",
          content: [
            "You localize the interface of a learning management system into Russian.",
            "Translate every string to natural, professional Russian (address the user as «вы»).",
            "Preserve exactly: {{placeholders}}, HTML tags, markdown, emoji, URLs, e-mail addresses.",
            "Never translate product names: Mentingo, LiveKit, SCORM, Stripe, Bunny, AI Mentor, AI Judge, XP.",
            'Answer with JSON only, same order and count: {"items":[{"v":"<translation>"}]}.',
          ].join("\n"),
        },
        { role: "user", content: JSON.stringify(prompt) },
      ];

      let payload;
      try {
        const startedAt = Date.now();
        const response = await complete({ endpoint, apiKey, model, messages });
        payload = parseJsonPayload(response.content);
        stats.requests += 1;
        stats.durationMs += Date.now() - startedAt;
      } catch (error) {
        stats.errors.push(error.message);
        if (attempt === attempts) break;
        await sleep(2_000 * attempt);
        attempt += 1;
        continue;
      }

      const items = Array.isArray(payload?.items) ? payload.items : [];
      const accepted = new Map();
      const rejected = [];
      batch.forEach((text, position) => {
        const value = items[position]?.v;
        const sourcePlaceholders = [...text.matchAll(/\{\{\s*([\w.[\]]+)\s*\}\}/g)]
          .map((m) => m[1])
          .sort()
          .join(",");
        const targetPlaceholders =
          typeof value === "string"
            ? [...value.matchAll(/\{\{\s*([\w.[\]]+)\s*\}\}/g)]
                .map((m) => m[1])
                .sort()
                .join(",")
            : "";
        const acceptable =
          typeof value === "string" &&
          value.trim() &&
          sourcePlaceholders === targetPlaceholders &&
          (/[a-zA-Z]{3,}/.test(text) ? /[\u0400-\u04FF]/.test(value) : true);

        if (acceptable) {
          accepted.set(text, value.trim());
          cache[createHash("sha1").update(text).digest("hex")] = value.trim();
        } else {
          rejected.push(text);
        }
      });

      for (const [source, value] of accepted) stats.translated.set(source, value);
      if (!rejected.length) {
        batch = [];
        break;
      }
      if (attempt === attempts) {
        stats.failed.push(...rejected);
        batch = [];
        break;
      }
      batch = rejected;
      attempt += 1;
    }
  }
}

export async function translateTypeScriptMaps({ repoRoot, model, options: mainOptions }) {
  options.locale = mainOptions.locale;
  options.source = mainOptions.source;
  options.batchSize = mainOptions.batchSize ?? 40;
  options.concurrency = mainOptions.concurrency ?? 4;
  options.dryRun = mainOptions.dryRun ?? false;
  options.files = mainOptions.files ?? [];

  const roots = options.files.length
    ? options.files.map((file) => path.resolve(repoRoot, file))
    : [
        path.join(repoRoot, "apps", "api", "src"),
        path.join(repoRoot, "apps", "web", "app"),
        path.join(repoRoot, "packages", "email-templates", "src"),
        path.join(repoRoot, "packages", "shared", "src"),
      ];

  const cacheDirectory = path.join(repoRoot, "node_modules", ".cache", "i18n");
  mkdirSync(cacheDirectory, { recursive: true });
  const cachePath = path.join(cacheDirectory, `cache-ts-${options.locale}.json`);
  const cache = existsSync(cachePath) ? JSON.parse(readFileSync(cachePath, "utf8")) : {};

  const stats = { requests: 0, durationMs: 0, errors: [], failed: [], translated: new Map() };
  const pendingFiles = [];
  const manualMaps = [];

  for (const root of roots) {
    for (const fileName of walkFiles(root)) {
      const sourceText = readFileSync(fileName, "utf8");
      if (!sourceText.includes("SUPPORTED_LANGUAGES") && !/^\s*(en|pl):/m.test(sourceText))
        continue;
      const { maps } = collectMaps(fileName, sourceText);
      if (!maps.length) continue;

      const entries = [];
      for (const map of maps) {
        const referenceLanguage = map.byLanguage.has(options.source)
          ? options.source
          : [...map.byLanguage.keys()][0];
        const property = map.byLanguage.get(referenceLanguage);
        const initializer = property.initializer;
        // `[SUPPORTED_LANGUAGES.EN]: EN_LABELS` points at another constant: a human has to add
        // the Russian constant, so the tool only reports it.
        if (
          !ts.isObjectLiteralExpression(initializer) &&
          !ts.isStringLiteral(initializer) &&
          !ts.isNoSubstitutionTemplateLiteral(initializer)
        ) {
          manualMaps.push(
            `${fileName}:${referenceLanguage} → ${initializer.getText().slice(0, 60)}`,
          );
          continue;
        }
        const strings = stringLiteralsIn(initializer).map((unit) => unit.text);
        entries.push({ property, strings, referenceLanguage });
      }

      pendingFiles.push({ fileName, sourceText, entries });
    }
  }

  const uniqueStrings = new Set();
  for (const file of pendingFiles) {
    for (const entry of file.entries) {
      for (const text of entry.strings) uniqueStrings.add(text);
    }
  }

  console.log(
    `TS maps: ${pendingFiles.reduce((sum, file) => sum + file.entries.length, 0)} maps in ${pendingFiles.length} files, ${uniqueStrings.size} unique strings`,
  );

  if (options.dryRun) {
    for (const file of pendingFiles) {
      console.log(`  ${path.relative(repoRoot, file.fileName)}: ${file.entries.length} map(s)`);
    }
    return stats;
  }

  const queue = [...uniqueStrings];
  const workerCount = Math.max(1, options.concurrency);
  const chunkSize = Math.ceil(queue.length / workerCount) || 1;
  await Promise.all(
    Array.from({ length: workerCount }, (_, index) =>
      translateStrings({
        strings: queue.slice(index * chunkSize, (index + 1) * chunkSize),
        endpoint: model.baseUrl,
        model: model.model,
        apiKey: model.apiKey,
        cache,
        stats,
      }),
    ),
  );

  writeFileSync(cachePath, JSON.stringify(cache));

  for (const file of pendingFiles) {
    const edits = [];
    for (const entry of file.entries) {
      let translatedSource;
      try {
        translatedSource = translateSource(entry.property.initializer, stats.translated);
      } catch (error) {
        throw new Error(`${file.fileName}: ${error.message}`);
      }
      const insertion = buildInsertion({
        sourceText: file.sourceText,
        property: entry.property,
        referenceLanguage: entry.referenceLanguage,
        translatedSource,
        style: { computed: ts.isComputedPropertyName(entry.property.name) },
      });
      edits.push(insertion);
    }
    edits.sort((left, right) => right.position - left.position);
    let text = file.sourceText;
    for (const edit of edits) {
      text = text.slice(0, edit.position) + edit.text + text.slice(edit.position);
    }
    writeFileSync(file.fileName, text);
    console.log(`  ${path.relative(repoRoot, file.fileName)}: +${edits.length} map(s)`);
  }

  console.log(
    `TS maps done: ${stats.translated.size} strings translated, ${stats.failed.length} failed`,
  );
  if (manualMaps.length) {
    console.log(`\nNeeds a Russian constant by hand (${manualMaps.length}):`);
    for (const entry of manualMaps) console.log(`  ${path.relative(repoRoot, entry)}`);
  }
  return stats;
}
