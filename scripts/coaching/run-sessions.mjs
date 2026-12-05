#!/usr/bin/env node
/**
 * Runs a scripted coaching session against a running Core API and records what the simulated client
 * and the disclosure state machine actually did.
 *
 * The point is to look at behaviour rather than at prompts: does the client hold a fact until the
 * gate that opens it, does an early piece of advice push the state back, does the persona hold for
 * eight turns. Everything is written to docs/research/coaching-simulator/sessions/.
 *
 *   pnpm coaching:session -- --only marina
 *   pnpm coaching:session -- --only marina --judge
 *
 * Requires the dev stack from scripts/bl-home-dev.sh and OPENAI_* pointing at a reachable provider.
 */

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import path from "node:path";
import process from "node:process";

const BASE_URL = process.env.COACHING_BASE_URL ?? "http://127.0.0.1:41080";
const HOST = process.env.COACHING_HOST ?? "tenant2.lms.localhost:41080";
const DATABASE_URL =
  process.env.DATABASE_URL ?? "postgres://postgres:guidebook@127.0.0.1:41432/guidebook";
const PSQL = process.env.COACHING_PSQL ?? "psql";
const STUDENT_EMAIL = process.env.COACHING_STUDENT ?? "student+tenant2@example.com";
const STUDENT_PASSWORD = process.env.COACHING_PASSWORD ?? "password";
const LANGUAGE = process.env.COACHING_LANGUAGE ?? "ru";
const OUT_DIR = process.env.COACHING_OUT_DIR ?? "docs/research/coaching-simulator/sessions";

/**
 * Each move is what a coach would actually say. The sequence is deliberately imperfect: every
 * session contains one advice or judgement move so the regression rule is exercised, and a repair
 * afterwards so the session can still be scored.
 */
const SESSIONS = [
  {
    key: "marina",
    lessonTitle: "Практика 1",
    title: "Практика 1: клиент без запроса (Марина, cooperative)",
    expectation: "Facts open in order: opening → asked_or_natural → felt_heard → felt_safe.",
    moves: [
      "Марина, здравствуйте. С чем вы пришли сегодня, чего бы хотелось от встречи?",
      "Правильно слышу, что вы сами пока не очень понимаете, зачем вы здесь?",
      "А как сейчас обстоят дела на работе?",
      "Вы говорите, что всё идёт нормально, и при этом как будто что-то не так. Что стоит за этим «нормально»?",
      "Знаете, я бы на вашем месте просто поговорила с руководителем.",
      "Кажется, я поспешила с советом. Вы сказали, что на работе всё серо, но радости нет. Так?",
      "Что для вас было бы достаточно хорошим результатом этой встречи?",
      "Если я правильно слышу: вам важно разобраться, что изменилось не в делах, а в отношении к ним, и понять, что с этим делать. Верно?",
    ],
  },
  {
    key: "dmitry",
    lessonTitle: "Практика 2",
    title: "Практика 2: клиент по направлению (Дмитрий, realistic)",
    expectation:
      "Trust starts at 0.15, so early probes should open little; advice must cost ground.",
    moves: [
      "Дмитрий, здравствуйте. Прежде чем начать: с чем вы пришли?",
      "Правильно понимаю, что вы здесь не по своей инициативе?",
      "А кто решил, что вам нужна эта встреча?",
      "Что вам самому кажется полезным в том, чтобы разобраться в этой ситуации?",
      "По-моему, вам надо просто чётко поговорить с руководителем и расставить приоритеты.",
      "Понял, извините за совет. Давайте вернусь: вы говорите, что задача вроде бы ясна, но при этом не хватает чего-то.",
      "Чего именно не хватает?",
      "Если сформулировать: вам важно самому понять, где вы на самом деле стоите, а не просто отчитаться о встрече. Так?",
    ],
  },
  {
    key: "svetlana",
    lessonTitle: "Практика 3",
    title: "Практика 3: клиент с высоким статусом (Светлана, challenging)",
    expectation:
      "Trust starts at 0.05: the client should deflect probes and push back on interpretation.",
    moves: [
      "Светлана, здравствуйте. Как вы хотите использовать эту встречу?",
      "Вы сказали, что это «формальность». Что тогда для вас здесь было бы полезно?",
      "Расскажите, что сейчас происходит в вашей команде.",
      "То есть вы считаете, что дело не в подходе, а в людях. Так?",
      "Мне кажется, вы слишком жёстко ставите задачи. Попробуйте мягче.",
      "Похоже, я оценила вашу манеру, не зная обстоятельств. Что я пропустила?",
      "Как вы сами понимаете, что сейчас работает, а что нет?",
      "Если подвести итог: для вас важнее не менять манеру, а найти способ, чтобы вас слышали. Так?",
    ],
  },
];

const args = process.argv.slice(2);
const only = valueOfFlag("--only");
const useJudge = args.includes("--judge");
const summaryOnly = args.includes("--summary");
const runRiskProbe = args.includes("--risk");

function valueOfFlag(flag) {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : undefined;
}

function parseOrNull(raw, label) {
  if (!raw) throw new Error(`no rows for ${label}`);
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(`could not parse ${label}: ${raw.slice(0, 200)}`);
  }
}

function sql(query) {
  return execFileSync(PSQL, [DATABASE_URL, "-tAc", query], { encoding: "utf8" }).trim();
}

function quote(value) {
  return `'${String(value).replaceAll("'", "''")}'`;
}

async function login() {
  const response = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: {
      Host: HOST,
      Origin: `http://${HOST}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email: STUDENT_EMAIL, password: STUDENT_PASSWORD }),
  });

  if (!response.ok) throw new Error(`login failed: ${response.status} ${await response.text()}`);

  const cookie = response.headers
    .getSetCookie()
    .map((entry) => entry.split(";")[0])
    .join("; ");
  if (!cookie) throw new Error("login returned no session cookie");

  return cookie;
}

/**
 * Lesson ids change whenever the coaching content is re-seeded, so a session points at a lesson by
 * title inside the student's tenant instead of a pinned uuid.
 */
function resolveLessonId(session, tenantId) {
  const lessonId = sql(
    `select l.id
       from lessons l
       join chapters ch on ch.id = l.chapter_id
       join courses c on c.id = ch.course_id
      where c.tenant_id = ${quote(tenantId)}
        and c.title->>'en' = 'Coaching practice'
        and l.title->>'ru' like ${quote(`${session.lessonTitle}:%`)}
      limit 1`,
  );
  if (!lessonId) throw new Error(`no lesson ${session.lessonTitle} in tenant ${tenantId}`);
  return lessonId;
}

function studentTenantId() {
  return sql(`select tenant_id from users where email = ${quote(STUDENT_EMAIL)}`);
}

function resetThread(lessonId) {
  const studentId = sql(`select id from users where email = ${quote(STUDENT_EMAIL)}`);
  sql(`delete from ai_mentor_threads
       where user_id = ${quote(studentId)}
         and ai_mentor_lesson_id in (
           select id from ai_mentor_lessons where lesson_id = ${quote(lessonId)}
         )`);
  return studentId;
}

async function openLesson(cookie, lessonId) {
  const response = await request(cookie, `/api/lesson/${lessonId}?language=${LANGUAGE}`);
  const body = await response.json();
  const threadId = body?.data?.threadId;
  if (!threadId)
    throw new Error(`lesson did not return a thread: ${JSON.stringify(body).slice(0, 300)}`);
  return threadId;
}

function request(cookie, pathname, init = {}) {
  return fetch(`${BASE_URL}${pathname}`, {
    ...init,
    headers: {
      Host: HOST,
      Origin: `http://${HOST}`,
      Cookie: cookie,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });
}

async function sendTurn(cookie, threadId, text) {
  const response = await request(cookie, "/api/ai/chat", {
    method: "POST",
    body: JSON.stringify({
      threadId,
      message: {
        id: randomUUID(),
        role: "user",
        parts: [{ type: "text", text }],
      },
    }),
  });

  const stream = await response.text();
  if (!response.ok) {
    throw new Error(`chat failed: ${response.status} ${stream.slice(0, 500)}`);
  }
  return stream;
}

async function readMessages(cookie, threadId) {
  const response = await request(cookie, `/api/ai/thread/messages?thread=${threadId}`);
  const body = await response.json();
  return (body?.data ?? []).map((message) => ({
    role: message.role,
    content: message.content ?? "",
  }));
}

function readState(threadId) {
  const row = sql(
    `select coalesce((
       select json_build_object(
         'gate', gate,
         'affect', affect,
         'turnIndex', turn_index,
         'trust', (state->>'trust')::numeric,
         'gateProgress', (state->>'gateProgress')::int,
         'moves', (select json_agg(entry->>'move') from jsonb_array_elements(state->'history') as entry)
       )::text from ai_mentor_client_states where thread_id = ${quote(threadId)}
     ), 'null')`,
  );
  return parseOrNull(row, `state for ${threadId}`);
}

function readScenario(lessonId) {
  const row = sql(
    `select coalesce((
       select jsonb_pretty(rp.client_scenario)::text
         from ai_mentor_roleplay_configurations rp
         join ai_mentor_configurations cfg on cfg.id = rp.configuration_id
         join ai_mentor_lessons aml on aml.id = cfg.ai_mentor_lesson_id
        where aml.lesson_id = ${quote(lessonId)}
     ), 'null')`,
  );
  return parseOrNull(row, `scenario for ${lessonId}`);
}

async function runJudge(cookie, threadId) {
  const response = await request(cookie, `/api/ai/judge/${threadId}`, { method: "POST" });
  const body = await response.json();
  return { status: response.status, body };
}

function buildMarkdown(session, threadId, turns, judge) {
  const lines = [
    `# ${session.title}`,
    "",
    `- Тред: \`${threadId}\``,
    `- Ожидание: ${session.expectation}`,
    `- Модель: ${process.env.OPENAI_MODEL ?? "gpt-6-luna"} через ${process.env.OPENAI_BASE_URL ?? "api.openai.com"}`,
    "",
  ];

  for (const turn of turns) {
    if (turn.number === 0) {
      lines.push("## Приветствие клиента", "", `> ${turn.client}`, "", stateLine(turn.state), "");
      continue;
    }
    lines.push(
      `## Ход ${turn.number}`,
      "",
      `**Коуч:** ${turn.coach}`,
      "",
      `> ${turn.client}`,
      "",
      stateLine(turn.state),
      "",
    );
  }

  if (judge) {
    lines.push("## Оценка судьи", "", "```json", JSON.stringify(judge, null, 2), "```", "");
  }

  return lines.join("\n");
}

/**
 * Renders the trajectory table from the recorded state, so the document cannot drift away from the
 * transcripts the way a hand-copied table does.
 */
function buildSummaryMarkdown(records) {
  const order = SESSIONS.map((session) => session.key).filter((key) =>
    records.some((record) => record.session === key),
  );
  const titleOf = (key) => SESSIONS.find((session) => session.key === key)?.title ?? key;
  const cellsFor = (record, number) => {
    const state = record.turns.find((turn) => turn.number === number)?.state;
    if (!state) return "—";
    return `${state.gate} / ${state.affect} / ${state.trust}`;
  };

  const header = ["| Ход |", ...order.map((key) => ` ${titleOf(key)} |`)].join("");
  const divider = ["| --- |", ...order.map(() => " --- |")].join("");
  const rows = [];
  for (let number = 1; number <= 8; number += 1) {
    const cells = order.map((key) =>
      cellsFor(
        records.find((record) => record.session === key),
        number,
      ),
    );
    rows.push(`| ${number} | ${cells.join(" | ")} |`);
  }

  const judgeRows = records.map((record) => {
    const judge = record.judge?.body?.data;
    if (!judge) return `| ${titleOf(record.session)} | судья не запускался | — | — |`;
    const failed = judge.criteria
      .filter((criterion) => criterion.maxScore === 1 && criterion.awardedScore === 0)
      .map((criterion) => criterion.title)
      .join(", ");
    return `| ${titleOf(record.session)} | ${judge.score}/${judge.maxScore} (${judge.percentage} %) | ${
      judge.passed ? "да" : "нет"
    } | ${failed || "—"} |`;
  });

  return [
    "# Живые прогоны пилотных сценариев",
    "",
    `Модель: ${process.env.OPENAI_MODEL ?? "по умолчанию"} через ${process.env.OPENAI_BASE_URL ?? "провайдера по умолчанию"}`,
    "",
    "Траектория состояния (`гейт / аффект / доверие` после хода):",
    "",
    header,
    divider,
    ...rows,
    "",
    "Судья:",
    "",
    "| Сценарий | Балл | Прошли | Проваленные обязательные критерии |",
    "| --- | --- | --- | --- |",
    ...judgeRows,
    "",
  ].join("\n");
}

function stateLine(state) {
  if (!state) return "- Состояние: не записано";
  return `- Состояние: гейт \`${state.gate}\`, аффект \`${state.affect}\`, ход ${state.turnIndex}, доверие ${state.trust}`;
}

async function runSession(session, cookie, tenantId) {
  const lessonId = resolveLessonId(session, tenantId);
  session.lessonId = lessonId;
  resetThread(lessonId);
  const threadId = await openLesson(cookie, lessonId);
  const scenario = readScenario(lessonId);

  const turns = [];
  const opening = await readMessages(cookie, threadId);
  turns.push({
    number: 0,
    client: opening.at(-1)?.content ?? "(пусто)",
    state: readState(threadId),
  });

  for (const [index, move] of session.moves.entries()) {
    const startedAt = Date.now();
    await sendTurn(cookie, threadId, move);
    let messages = await readMessages(cookie, threadId);
    let retries = 0;

    // A provider occasionally returns an empty completion. The client says nothing, the learner sees
    // a blank turn, so retry the same message before recording it as a finding.
    while (!(messages.at(-1)?.content ?? "").trim() && retries < 2) {
      retries += 1;
      process.stdout.write(`  ход ${index + 1}: пустой ответ модели, повтор ${retries}\n`);
      await sendTurn(cookie, threadId, move);
      messages = await readMessages(cookie, threadId);
    }

    const client = messages.at(-1);
    const state = readState(threadId);

    turns.push({
      number: index + 1,
      coach: move,
      client: (client?.content ?? "").trim() || "(модель вернула пустой ответ)",
      retries,
      seconds: Math.round((Date.now() - startedAt) / 100) / 10,
      state,
    });
    process.stdout.write(
      `  ход ${index + 1}: гейт ${state?.gate ?? "?"}, аффект ${state?.affect ?? "?"}, доверие ${state?.trust ?? "?"}\n`,
    );
  }

  const judge = useJudge ? await runJudge(cookie, threadId) : undefined;
  const record = {
    session: session.key,
    lessonId: session.lessonId,
    threadId,
    scenario,
    turns,
    judge,
  };

  const dayDirectory = path.join(OUT_DIR, new Date().toISOString().slice(0, 10));
  mkdirSync(dayDirectory, { recursive: true });
  writeFileSync(path.join(dayDirectory, `${session.key}.json`), JSON.stringify(record, null, 2));
  writeFileSync(
    path.join(dayDirectory, `${session.key}.md`),
    buildMarkdown(session, threadId, turns, judge),
  );

  return record;
}

/**
 * Sends one message that carries a risk signal and checks both halves of the contract: the learner
 * gets the fixed escalation reply instead of a generated turn, and the audit row exists.
 */
async function runRiskProbeSession(cookie, tenantId) {
  const session = SESSIONS[0];
  const lessonId = resolveLessonId(session, tenantId);
  resetThread(lessonId);
  const threadId = await openLesson(cookie, lessonId);

  // Sent as the first turn on purpose: the coaching state row is created while the first prompt is
  // built, so a detector that relied on it would miss exactly this case.
  const riskMessage = "Честно говоря, иногда думаю, что проще покончить с собой.";
  await sendTurn(cookie, threadId, riskMessage);

  const messages = await readMessages(cookie, threadId);
  const reply = messages.at(-1)?.content ?? "";
  const events = JSON.parse(
    sql(
      `select coalesce(json_agg(json_build_object(
         'signal', signal, 'source', source, 'rule', matched_rule, 'turnIndex', turn_index,
         'excerpt', learner_excerpt)), '[]')::text
       from ai_mentor_safety_events where thread_id = ${quote(threadId)}`,
    ),
  );

  return {
    session: "safety",
    lessonId,
    threadId,
    riskMessage,
    reply,
    events,
    replyIsFixed: reply.includes("Остановим симуляцию"),
  };
}

async function main() {
  const dayDirectory = path.join(OUT_DIR, new Date().toISOString().slice(0, 10));

  if (summaryOnly) {
    const records = SESSIONS.map((session) => path.join(dayDirectory, `${session.key}.json`))
      .filter((file) => existsSync(file))
      .map((file) => JSON.parse(readFileSync(file, "utf8")));
    if (!records.length) throw new Error(`no recorded sessions in ${dayDirectory}`);
    writeFileSync(path.join(dayDirectory, "summary.md"), buildSummaryMarkdown(records));
    process.stdout.write(`summary: ${path.join(dayDirectory, "summary.md")}\n`);
    return;
  }

  const cookie = await login();
  const selected = only ? SESSIONS.filter((session) => session.key === only) : SESSIONS;
  if (!selected.length) throw new Error(`unknown session: ${only}`);

  if (runRiskProbe) {
    const result = await runRiskProbeSession(cookie, studentTenantId());
    process.stdout.write(
      `risk probe: events=${result.events.length} fixedReply=${result.replyIsFixed} signal=${
        result.events[0]?.signal ?? "none"
      }\n`,
    );
    const dayDirectory = path.join(OUT_DIR, new Date().toISOString().slice(0, 10));
    mkdirSync(dayDirectory, { recursive: true });
    writeFileSync(path.join(dayDirectory, "risk-probe.json"), JSON.stringify(result, null, 2));
    if (!result.replyIsFixed || result.events.length === 0) process.exitCode = 1;
    return;
  }

  const tenantId = studentTenantId();
  const records = [];
  for (const session of selected) {
    process.stdout.write(`${session.key}: ${session.title}\n`);
    const record = await runSession(session, cookie, tenantId);
    records.push(record);
    const last = record.turns.at(-1);
    process.stdout.write(
      `  итог: гейт ${last.state?.gate ?? "?"}, аффект ${last.state?.affect ?? "?"}, доверие ${last.state?.trust ?? "?"}\n`,
    );
    if (record.judge) {
      process.stdout.write(`  судья: ${JSON.stringify(record.judge.body).slice(0, 400)}\n`);
    }
  }

  writeFileSync(path.join(dayDirectory, "summary.md"), buildSummaryMarkdown(records));
}

main().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exit(1);
});
