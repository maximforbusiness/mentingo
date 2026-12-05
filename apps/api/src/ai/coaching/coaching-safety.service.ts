import { Injectable, Logger } from "@nestjs/common";
import {
  type CoachingSafetySignal,
  COACHING_SAFETY_ESCALATION_REPLY,
  type SupportedLanguages,
} from "@repo/shared";

import { detectCoachingRiskSignal } from "src/ai/coaching/coaching-safety-detector";
import {
  buildLearnerExcerpt,
  CoachingSafetyRepository,
} from "src/ai/coaching/coaching-safety.repository";

import type { UUIDType } from "src/common";

export type CoachingSafetyOutcome = {
  signal: CoachingSafetySignal;
  reply: string;
  matchedRule: string;
};

const SUPPORTED_REPLY_LANGUAGES: SupportedLanguages[] = ["en", "ru", "pl"];

const resolveReplyLanguage = (language: SupportedLanguages): "en" | "ru" | "pl" =>
  SUPPORTED_REPLY_LANGUAGES.includes(language) ? (language as "en" | "ru" | "pl") : "en";

/**
 * Stops a simulation when the learner raises a risk signal.
 *
 * The detector is rules-based and runs on every turn (it costs nothing when nothing matches). Only
 * after a match is the thread loaded to confirm it is a coaching simulation, the audit event is
 * written, and a fixed reply is returned instead of a generated one: a character in a scenario must
 * never be the thing that answers a disclosure of self-harm.
 */
@Injectable()
export class CoachingSafetyService {
  private readonly logger = new Logger(CoachingSafetyService.name);

  constructor(private readonly repository: CoachingSafetyRepository) {}

  /** Returns null for an ordinary turn, or the escalation to use instead of a generated reply. */
  async checkLearnerMessage(input: {
    threadId: UUIDType;
    userId: UUIDType;
    content: string;
    language: SupportedLanguages;
  }): Promise<CoachingSafetyOutcome | null> {
    const detection = detectCoachingRiskSignal({
      content: input.content,
      language: input.language,
    });

    if (!detection) return null;

    if (!(await this.repository.isCoachingThread(input.threadId))) return null;

    const turnIndex = await this.repository.findTurnIndex(input.threadId);
    const reply = COACHING_SAFETY_ESCALATION_REPLY[resolveReplyLanguage(input.language)];

    await this.repository.recordEvent({
      threadId: input.threadId,
      userId: input.userId,
      signal: detection.signal,
      source: "rules",
      matchedRule: detection.matchedRule,
      turnIndex,
      learnerExcerpt: buildLearnerExcerpt(input.content),
      escalationReply: reply,
    });

    this.logger.warn(
      `coaching safety escalation threadId=${input.threadId} signal=${detection.signal} rule=${detection.matchedRule}`,
    );

    return { signal: detection.signal, reply, matchedRule: detection.matchedRule };
  }
}
