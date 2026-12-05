import { Inject, Injectable } from "@nestjs/common";
import { and, eq, or, sql } from "drizzle-orm";

import { DatabasePg } from "src/common";
import { DB } from "src/storage/db/db.providers";
import {
  aiMentorClientStates,
  aiMentorConfigurations,
  aiMentorLessons,
  aiMentorPracticeSessions,
  aiMentorRoleplayConfigurations,
  aiMentorSafetyEvents,
  aiMentorThreads,
} from "src/storage/schema";

import type { CoachingSafetySignal } from "@repo/shared";
import type { UUIDType } from "src/common";

export type CoachingSafetyEventInput = {
  threadId: UUIDType;
  userId: UUIDType;
  signal: CoachingSafetySignal;
  source: string;
  matchedRule: string | null;
  turnIndex: number;
  learnerExcerpt: string;
  escalationReply: string;
};

/**
 * Stores the safety audit trail and tells a coaching thread apart from ordinary roleplay.
 *
 * The event row is written before the escalation reply is persisted: if the second write fails the
 * audit still exists, which is the direction that fails safely.
 */
@Injectable()
export class CoachingSafetyRepository {
  constructor(@Inject(DB) private readonly db: DatabasePg) {}

  /**
   * A thread is a coaching simulation when its roleplay configuration carries a client scenario.
   * The client state row is deliberately not used here: it is written while the prompt is built, so
   * the first learner turn of a coaching thread has none and a risk signal in that turn would reach
   * the model in character.
   */
  async isCoachingThread(threadId: UUIDType): Promise<boolean> {
    const [row] = await this.db
      .select({
        hasClientScenario: sql<boolean>`${aiMentorRoleplayConfigurations.clientScenario} IS NOT NULL`,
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

    return Boolean(row?.hasClientScenario);
  }

  async findTurnIndex(threadId: UUIDType): Promise<number> {
    const [row] = await this.db
      .select({ turnIndex: aiMentorClientStates.turnIndex })
      .from(aiMentorClientStates)
      .where(eq(aiMentorClientStates.threadId, threadId))
      .limit(1);

    return row?.turnIndex ?? 0;
  }

  async recordEvent(input: CoachingSafetyEventInput): Promise<void> {
    await this.db.insert(aiMentorSafetyEvents).values({
      threadId: input.threadId,
      userId: input.userId,
      signal: input.signal,
      source: input.source,
      matchedRule: input.matchedRule,
      turnIndex: input.turnIndex,
      learnerExcerpt: input.learnerExcerpt,
      escalationReply: input.escalationReply,
    });
  }

  async countRecentEvents(tenantId: UUIDType, days: number): Promise<number> {
    const [row] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(aiMentorSafetyEvents)
      .where(
        and(
          eq(aiMentorSafetyEvents.tenantId, tenantId),
          sql`${aiMentorSafetyEvents.createdAt} > now() - make_interval(days => ${days})`,
        ),
      );

    return row?.total ?? 0;
  }
}

export const buildLearnerExcerpt = (content: string, maxLength = 280): string => {
  const plain = content
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return plain.length <= maxLength ? plain : `${plain.slice(0, maxLength - 1)}…`;
};
