import { Injectable, Logger } from "@nestjs/common";
import {
  type CoachingClientScenario,
  COACHING_CLIENT_AFFECT,
  type CoachingClientState,
  type CoachingCoachMove,
  type SupportedLanguages,
} from "@repo/shared";

import { classifyCoachMove } from "src/ai/coaching/coaching-move-classifier";
import {
  type CoachingStateBlockVariables,
  buildStateBlockVariables,
} from "src/ai/coaching/coaching-state-block";
import { applyCoachMove, createInitialClientState } from "src/ai/coaching/coaching-state-machine";
import { CoachingStateRepository } from "src/ai/coaching/coaching-state.repository";

import type { UUIDType } from "src/common";

export type CoachingTurnPreparation = {
  move: CoachingCoachMove;
  moveConfidence: number;
  moveRule: string;
  state: CoachingClientState;
  variables: CoachingStateBlockVariables;
};

/**
 * Owns the client state of a coaching roleplay thread.
 *
 * The behaviour is data-driven: gate rules and regressions come from the scenario, the classifier
 * turns the learner's message into one observable move, and the resulting state decides which facts
 * the model may see. Nothing here depends on the model's willingness to follow instructions.
 */
@Injectable()
export class CoachingStateService {
  private readonly logger = new Logger(CoachingStateService.name);

  constructor(private readonly coachingStateRepository: CoachingStateRepository) {}

  /** Returns null for threads whose roleplay has no coaching scenario attached. */
  async prepareTurn(input: {
    threadId: UUIDType;
    learnerMessage: string;
    /** Learner message identifier, used so a retried request does not advance the client twice. */
    turnKey?: string;
  }): Promise<CoachingTurnPreparation | null> {
    const scenarioForThread = await this.coachingStateRepository.findScenarioForThread(
      input.threadId,
    );

    if (!scenarioForThread?.clientScenario) return null;

    const scenario: CoachingClientScenario = scenarioForThread.clientScenario;
    const language: SupportedLanguages = scenarioForThread.userLanguage;
    const storedState = await this.coachingStateRepository.findState(input.threadId);

    const state =
      storedState ??
      createInitialClientState({
        policy: scenarioForThread.disclosurePolicy,
        affectStart: scenario.client?.affectStart ?? COACHING_CLIENT_AFFECT.GUARDED,
        trustStart: scenario.client?.trustStart ?? 0,
      });

    const classification = classifyCoachMove({ content: input.learnerMessage, language });

    const applied = applyCoachMove({
      state,
      move: classification.move,
      policy: scenarioForThread.disclosurePolicy,
      turnKey: input.turnKey,
    });

    if (applied.applied) {
      await this.coachingStateRepository.saveState(input.threadId, applied.state);
    }

    if (classification.confidence < 0.5) {
      this.logger.debug(
        `Low-confidence move classification for thread ${input.threadId}: ${classification.move} (${classification.matchedRule})`,
      );
    }

    return {
      move: classification.move,
      moveConfidence: classification.confidence,
      moveRule: classification.matchedRule,
      state: applied.state,
      variables: buildStateBlockVariables({
        state: applied.state,
        move: classification.move,
        scenario,
        language,
      }),
    };
  }
}
