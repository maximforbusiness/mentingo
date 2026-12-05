import { Inject, Injectable } from "@nestjs/common";
import { eq, or, sql } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { DB } from "src/storage/db/db.providers";
import {
  aiMentorClientStates,
  aiMentorConfigurations,
  aiMentorLessons,
  aiMentorPracticeSessions,
  aiMentorRoleplayConfigurations,
  aiMentorThreads,
} from "src/storage/schema";

import type {
  CoachingClientScenario,
  CoachingClientState,
  CoachingDisclosurePolicy,
  SupportedLanguages,
} from "@repo/shared";
import type { UUIDType } from "src/common";

export type CoachingScenarioForThread = {
  clientScenario: CoachingClientScenario | null;
  disclosurePolicy: CoachingDisclosurePolicy | null;
  userLanguage: SupportedLanguages;
};

@Injectable()
export class CoachingStateRepository {
  constructor(@Inject(DB) private readonly db: DatabasePg) {}

  /** Scenario configuration attached to the thread, for both lesson and practice threads. */
  async findScenarioForThread(threadId: UUIDType): Promise<CoachingScenarioForThread | null> {
    const [row] = await this.db
      .select({
        clientScenario: aiMentorRoleplayConfigurations.clientScenario,
        disclosurePolicy: aiMentorRoleplayConfigurations.disclosurePolicy,
        userLanguage: aiMentorThreads.userLanguage,
      })
      .from(aiMentorThreads)
      .leftJoin(aiMentorLessons, eq(aiMentorThreads.aiMentorLessonId, aiMentorLessons.id))
      .leftJoin(
        aiMentorPracticeSessions,
        eq(aiMentorThreads.practiceSessionId, aiMentorPracticeSessions.id),
      )
      .leftJoin(
        aiMentorConfigurations,
        or(
          eq(aiMentorConfigurations.aiMentorLessonId, aiMentorLessons.id),
          eq(aiMentorConfigurations.practiceSessionId, aiMentorPracticeSessions.id),
        ),
      )
      .leftJoin(
        aiMentorRoleplayConfigurations,
        eq(aiMentorRoleplayConfigurations.configurationId, aiMentorConfigurations.id),
      )
      .where(eq(aiMentorThreads.id, threadId))
      .limit(1);

    if (!row) return null;

    return {
      clientScenario: row.clientScenario ?? null,
      disclosurePolicy: row.disclosurePolicy ?? null,
      userLanguage: (row.userLanguage as SupportedLanguages) ?? "en",
    };
  }

  async findState(threadId: UUIDType): Promise<CoachingClientState | null> {
    const [row] = await this.db
      .select({ state: aiMentorClientStates.state })
      .from(aiMentorClientStates)
      .where(eq(aiMentorClientStates.threadId, threadId))
      .limit(1);

    return row?.state ?? null;
  }

  async saveState(threadId: UUIDType, state: CoachingClientState): Promise<void> {
    // The explicit cast keeps the value a JSON object: letting the driver serialise the parameter
    // stores a JSON string instead, which reads back correctly but makes state fields invisible to
    // SQL (`state->>'gate'` returns null).
    const stateValue = sql`${state}::jsonb`;
    const values = {
      threadId,
      state: stateValue,
      gate: state.gate,
      affect: state.affect,
      turnIndex: state.turnIndex,
    };

    await this.db
      .insert(aiMentorClientStates)
      .values(values)
      .onConflictDoUpdate({
        target: aiMentorClientStates.threadId,
        set: {
          state: stateValue,
          gate: values.gate,
          affect: values.affect,
          turnIndex: values.turnIndex,
        },
      });
  }
}
