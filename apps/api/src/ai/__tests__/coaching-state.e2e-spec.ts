import { COACHING_CLIENT_AFFECT, COACHING_DISCLOSURE_GATE } from "@repo/shared";
import { eq, sql } from "drizzle-orm";

import { CoachingSafetyRepository } from "src/ai/coaching/coaching-safety.repository";
import { CoachingStateService } from "src/ai/coaching/coaching-state.service";
import { PromptService } from "src/ai/services/prompt.service";
import { RagService } from "src/ai/services/rag.service";
import { MESSAGE_ROLE } from "src/ai/utils/ai.type";
import { DB } from "src/storage/db/db.providers";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";
import {
  aiMentorClientStates,
  aiMentorRoleplayConfigurations,
  aiMentorThreads,
  tenants,
} from "src/storage/schema";

import { createE2ETest } from "../../../test/create-e2e-test";
import { createSettingsFactory } from "../../../test/factory/settings.factory";
import { createUserFactory } from "../../../test/factory/user.factory";

import { createAiMentorLessonFactory } from "./createAiMentorLesson";

import type { INestApplication } from "@nestjs/common";
import type { CoachingClientScenario } from "@repo/shared";
import type { DatabasePg } from "src/common";

const scenario: CoachingClientScenario = {
  client: {
    surface: { ru: "У меня всё нормально.", en: "I am fine." },
    processingPolicy: { ru: "Отвечает только на вопрос.", en: "Answers only what is asked." },
    innerMonologue: { ru: "Всё равно не поймут.", en: "They will not understand anyway." },
    affectStart: COACHING_CLIENT_AFFECT.GUARDED,
    trustStart: 0.2,
  },
  facts: [
    {
      id: "opening-fact",
      openAt: COACHING_DISCLOSURE_GATE.OPENING,
      text: { ru: "На работе много дел.", en: "Work is busy." },
    },
    {
      id: "asked-fact",
      openAt: COACHING_DISCLOSURE_GATE.ASKED_OR_NATURAL,
      text: { ru: "Срок сдвигали дважды.", en: "The deadline moved twice." },
      topics: ["сроки"],
    },
    {
      id: "safe-fact",
      openAt: COACHING_DISCLOSURE_GATE.FELT_SAFE,
      text: { ru: "Я боюсь, что меня уволят.", en: "I am afraid of being fired." },
      guardOn: ["advice"],
      topics: ["страх"],
    },
  ],
  disclosurePolicy: {},
  antiGoals: [],
};

describe("Coaching client state (real database)", () => {
  let app: INestApplication;
  let dbAdmin: DatabasePg;
  let tenantId: string;
  let userId: string;
  let threadId: string;

  beforeAll(async () => {
    const context = await createE2ETest({
      useDbProxy: true,
      customProviders: [
        { provide: RagService, useValue: { getContext: jest.fn(async () => ({ chunks: [] })) } },
      ],
    });
    app = context.app;
    dbAdmin = context.dbAdmin;
    tenantId = context.defaultTenantId;

    await dbAdmin.execute(sql`SELECT set_config('app.tenant_id', ${tenantId}, false)`);
    await createSettingsFactory(dbAdmin).create({ userId: null });

    const user = await createUserFactory(dbAdmin)
      .withCredentials({ password: "Password123@" })
      .withUserSettings(dbAdmin)
      .create();
    userId = user.id;

    const mentorLesson = await createAiMentorLessonFactory(dbAdmin).create();

    await dbAdmin
      .update(aiMentorRoleplayConfigurations)
      .set({ clientScenario: sql`${scenario}::jsonb` })
      .where(
        eq(
          aiMentorRoleplayConfigurations.configurationId,
          sql`(select id from ai_mentor_configurations where ai_mentor_lesson_id = ${mentorLesson.id})`,
        ),
      );

    const [thread] = await dbAdmin
      .insert(aiMentorThreads)
      .values({
        userId,
        tenantId,
        aiMentorLessonId: mentorLesson.id,
        userLanguage: "ru",
      })
      .returning();
    threadId = thread.id;
  });

  afterAll(async () => {
    await app?.close();
  });

  /** Direct service calls bypass the request interceptor, so the tenant context is provided here. */
  const prepareTurn = async (input: { learnerMessage: string; turnKey: string }) => {
    const runner = app.get(TenantDbRunnerService);

    return runner.runWithTenantTransaction(tenantId, () =>
      app.get(CoachingStateService).prepareTurn({ threadId, ...input }),
    );
  };

  const readState = async () => {
    const [row] = await dbAdmin
      .select()
      .from(aiMentorClientStates)
      .where(eq(aiMentorClientStates.threadId, threadId));

    return row;
  };

  it("recognises a coaching thread before any client state exists", async () => {
    const runner = app.get(TenantDbRunnerService);

    const isCoachingThread = await runner.runWithTenantTransaction(tenantId, () =>
      app.get(CoachingSafetyRepository).isCoachingThread(threadId as never),
    );

    // No turn has run yet, so ai_mentor_client_states is empty: a detector that keyed on that row
    // would let a risk signal in the first message reach the character.
    expect(await readState()).toBeUndefined();
    expect(isCoachingThread).toBe(true);
  });

  it("persists the state of a real conversation turn", async () => {
    const preparation = await prepareTurn({
      learnerMessage: "Как прошла эта неделя?",
      turnKey: "turn-1",
    });

    expect(preparation?.move).toBe("open_question");
    expect(preparation?.state.gate).toBe(COACHING_DISCLOSURE_GATE.ASKED_OR_NATURAL);
    expect(preparation?.variables.allowedFacts).toContain("Срок сдвигали дважды.");
    expect(preparation?.variables.allowedFacts).not.toContain("уволят");

    const stored = await readState();

    expect(stored?.gate).toBe(COACHING_DISCLOSURE_GATE.ASKED_OR_NATURAL);
    expect(stored?.turnIndex).toBe(1);
    expect(stored?.state.history).toHaveLength(1);
  });

  it("does not advance the client twice for the same learner message", async () => {
    await prepareTurn({ learnerMessage: "Как прошла эта неделя?", turnKey: "turn-1" });

    const stored = await readState();

    expect(stored?.turnIndex).toBe(1);
  });

  it("moves the client back when the coach gives advice", async () => {
    const preparation = await prepareTurn({
      learnerMessage: "Тебе нужно поговорить с руководителем.",
      turnKey: "turn-2",
    });

    expect(preparation?.move).toBe("advice");
    expect(preparation?.state.gate).toBe(COACHING_DISCLOSURE_GATE.OPENING);
    expect(preparation?.state.affect).toBe(COACHING_CLIENT_AFFECT.UPSET);

    const stored = await readState();

    expect(stored?.gate).toBe(COACHING_DISCLOSURE_GATE.OPENING);
    expect(stored?.affect).toBe(COACHING_CLIENT_AFFECT.UPSET);
    expect(stored?.turnIndex).toBe(2);
  });

  it("keeps another tenant from reading the state", async () => {
    const [foreignTenant] = await dbAdmin
      .insert(tenants)
      .values({ name: "Other organization", host: `https://coaching-${crypto.randomUUID()}.local` })
      .returning();

    const runner = app.get(TenantDbRunnerService);

    // `db` above is the admin connection, which bypasses RLS; the tenant-scoped reads have to go
    // through the application connection the app itself uses.
    const appDb = app.get<DatabasePg>(DB);

    const foreignRows = await runner.runWithTenantTransaction(foreignTenant.id, () =>
      appDb.select({ id: aiMentorClientStates.id }).from(aiMentorClientStates),
    );

    expect(foreignRows).toEqual([]);

    const ownRows = await runner.runWithTenantTransaction(tenantId, () =>
      appDb.select({ id: aiMentorClientStates.id }).from(aiMentorClientStates),
    );

    expect(ownRows.length).toBe(1);

    await dbAdmin.delete(tenants).where(eq(tenants.id, foreignTenant.id));
  });
});

describe("Coaching state block in the assembled prompt", () => {
  let promptContext: Awaited<ReturnType<typeof createE2ETest>> | undefined;

  afterAll(async () => {
    await promptContext?.app.close();
  });

  it("keeps the block out of the way of the history and withholds closed facts", async () => {
    const context = await createE2ETest({
      useDbProxy: true,
      customProviders: [
        { provide: RagService, useValue: { getContext: jest.fn(async () => ({ chunks: [] })) } },
      ],
    });
    promptContext = context;
    const tenantId = context.defaultTenantId;
    await context.dbAdmin.execute(sql`SELECT set_config('app.tenant_id', ${tenantId}, false)`);
    await createSettingsFactory(context.dbAdmin).create({ userId: null });

    const user = await createUserFactory(context.dbAdmin)
      .withCredentials({ password: "Password123@" })
      .withUserSettings(context.dbAdmin)
      .create();

    const mentorLesson = await createAiMentorLessonFactory(context.dbAdmin).create();
    await context.dbAdmin
      .update(aiMentorRoleplayConfigurations)
      .set({ clientScenario: sql`${scenario}::jsonb` })
      .where(
        eq(
          aiMentorRoleplayConfigurations.configurationId,
          sql`(select id from ai_mentor_configurations where ai_mentor_lesson_id = ${mentorLesson.id})`,
        ),
      );

    const [thread] = await context.dbAdmin
      .insert(aiMentorThreads)
      .values({
        userId: user.id,
        tenantId,
        aiMentorLessonId: mentorLesson.id,
        userLanguage: "ru",
      })
      .returning();

    const runner = context.app.get(TenantDbRunnerService);
    const messages = await runner.runWithTenantTransaction(tenantId, () =>
      context.app.get(PromptService).buildPrompt(thread.id, "Как прошла неделя?", false, "turn-1"),
    );

    const stateBlock = messages.find(
      (message) =>
        message.role === MESSAGE_ROLE.SYSTEM && message.content.includes("<client_state>"),
    );

    expect(stateBlock).toBeDefined();
    expect(messages[messages.length - 1]).not.toBe(stateBlock);
    expect(stateBlock?.content).toContain("Срок сдвигали дважды.");
    expect(stateBlock?.content).not.toContain("уволят");
    expect(stateBlock?.content).toContain("- страх");
  });
});
