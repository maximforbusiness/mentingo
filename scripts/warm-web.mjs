#!/usr/bin/env node
/**
 * Warms the Vite dev module graph.
 *
 * Vite compiles modules on demand, so the first page load after `start` walks the whole import graph —
 * several hundred requests plus a large CSS transform. Locally that is a few seconds; through the BB Connect
 * tunnel it outlives the proxy timeout and the browser shows 504 on root.tsx and ERR_TIMED_OUT on
 * index.css. Walking the graph once here makes every later request take milliseconds.
 *
 *   node scripts/warm-web.mjs
 *   node scripts/warm-web.mjs --host lms.maxim.org.ru
 *
 * Полный граф — около трёх тысяч модулей; дефолтный лимит 5000 выбран так, чтобы обход дренировал очередь
 * без флагов (с прежним дефолтом 600 он обрывался на ~600 модулях и оставлял остальное холодным).
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
};

const port = flag("--port", "41080");
const host = flag("--host", "tenant2.lms.localhost:41080");
const limit = Number(flag("--limit", 5000));
const base = `http://127.0.0.1:${port}`;

/**
 * Маршруты Remix подключаются динамически, поэтому обход от «/» их не видит: страницы за логином
 * компилируются только когда пользователь в них заходит. Собираем их из routes.ts и ставим в очередь.
 */
function routeModules() {
  const source = readFileSync(
    path.join(process.cwd(), "apps/web/routes.ts"),
    "utf8",
  );
  const found = new Set();
  for (const match of source.matchAll(/"((?:modules|routes)[^"]+\.tsx?)"/g)) {
    found.add(`/app/${match[1]}?import`);
  }
  return [...found];
}

const seen = new Set();
const queued = new Set(["/", ...routeModules()]);
const queue = [...queued];
const failures = [];

async function fetchModule(path) {
  try {
    const response = await fetch(base + path, {
      headers: { Host: host, Accept: "*/*" },
      signal: AbortSignal.timeout(120_000),
    });
    const text = await response.text();
    if (!response.ok) failures.push(`${path} → ${response.status}`);
    return text;
  } catch (error) {
    failures.push(`${path} → ${error.message}`);
    return "";
  }
}

function importsOf(text) {
  const found = new Set();
  const patterns = [
    /from\s+"(\/[^"]+)"/g,
    /import\s*\(\s*"(\/[^"]+)"\s*\)/g,
    /import\s+"(\/[^"]+)"/g,
  ];
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) found.add(match[1]);
  }
  return [...found];
}

let fetched = 0;

while (queue.length && fetched < limit) {
  const batch = queue.splice(0, 8).filter((path) => !seen.has(path));
  // Пустая пачка значит «в голове очереди одни повторы», а не «работа кончилась»: раньше здесь стоял
  // break, и обход обрывался, не догрев остаток графа.
  if (!batch.length) continue;
  batch.forEach((path) => seen.add(path));

  const texts = await Promise.all(batch.map((path) => fetchModule(path)));
  for (const text of texts) {
    fetched += 1;
    if (!text) continue;
    for (const next of importsOf(text)) {
      if (seen.has(next) || queued.has(next)) continue;
      queued.add(next);
      queue.push(next);
    }
  }
}

process.stdout.write(`прогрето модулей: ${fetched}, ошибок: ${failures.length}\n`);
for (const failure of failures.slice(0, 10)) process.stdout.write(`  ${failure}\n`);
