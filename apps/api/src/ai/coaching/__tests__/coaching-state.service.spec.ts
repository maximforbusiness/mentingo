import {
  COACHING_CLIENT_AFFECT,
  COACHING_COACH_MOVE,
  COACHING_DISCLOSURE_GATE,
  type CoachingClientScenario,
} from "@repo/shared";

import { CoachingStateService } from "src/ai/coaching/coaching-state.service";

import type { CoachingStateRepository } from "src/ai/coaching/coaching-state.repository";

const scenario: CoachingClientScenario = {
  client: {
    surface: { en: "I am fine." },
    processingPolicy: { en: "Answers only what is asked." },
    innerMonologue: { en: "They will not understand." },
    affectStart: COACHING_CLIENT_AFFECT.GUARDED,
    trustStart: 0,
  },
  facts: [
    { id: "surface", openAt: COACHING_DISCLOSURE_GATE.OPENING, text: { en: "Work is busy." } },
    {
      id: "deadline",
      openAt: COACHING_DISCLOSURE_GATE.ASKED_OR_NATURAL,
      text: { en: "The deadline moved twice." },
      topics: ["deadline"],
    },
  ],
  disclosurePolicy: {},
  antiGoals: [],
};

const createRepository = (overrides: Partial<CoachingStateRepository> = {}) =>
  ({
    findScenarioForThread: jest.fn().mockResolvedValue({
      clientScenario: scenario,
      disclosurePolicy: null,
      userLanguage: "en",
    }),
    findState: jest.fn().mockResolvedValue(null),
    saveState: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  }) as unknown as CoachingStateRepository & {
    findScenarioForThread: jest.Mock;
    findState: jest.Mock;
    saveState: jest.Mock;
  };

describe("CoachingStateService", () => {
  it("does nothing for a thread without a coaching scenario", async () => {
    const repository = createRepository({
      findScenarioForThread: jest.fn().mockResolvedValue({
        clientScenario: null,
        disclosurePolicy: null,
        userLanguage: "en",
      }),
    });
    const service = new CoachingStateService(repository);

    const preparation = await service.prepareTurn({
      threadId: "thread-1",
      learnerMessage: "What is going on?",
    });

    expect(preparation).toBeNull();
    expect(repository.saveState).not.toHaveBeenCalled();
  });

  it("classifies the message, advances the client and persists the new state", async () => {
    const repository = createRepository();
    const service = new CoachingStateService(repository);

    const preparation = await service.prepareTurn({
      threadId: "thread-1",
      learnerMessage: "What has been hardest this week?",
      turnKey: "message-1",
    });

    expect(preparation?.move).toBe(COACHING_COACH_MOVE.OPEN_QUESTION);
    expect(preparation?.state.gate).toBe(COACHING_DISCLOSURE_GATE.ASKED_OR_NATURAL);
    expect(preparation?.variables.allowedFacts).toContain("The deadline moved twice.");
    expect(repository.saveState).toHaveBeenCalledTimes(1);
  });

  it("resumes from the stored state instead of starting over", async () => {
    const repository = createRepository({
      findState: jest.fn().mockResolvedValue({
        gate: COACHING_DISCLOSURE_GATE.ASKED_OR_NATURAL,
        gateProgress: 0,
        affect: COACHING_CLIENT_AFFECT.NEUTRAL,
        trust: 0.1,
        turnIndex: 3,
        history: [],
      }),
    });
    const service = new CoachingStateService(repository);

    const preparation = await service.prepareTurn({
      threadId: "thread-1",
      learnerMessage: "You feel like nobody hears you.",
      turnKey: "message-2",
    });

    expect(preparation?.state.gate).toBe(COACHING_DISCLOSURE_GATE.FELT_HEARD);
    expect(preparation?.state.turnIndex).toBe(4);
  });

  it("does not persist again when the same learner turn is replayed", async () => {
    const storedState = {
      gate: COACHING_DISCLOSURE_GATE.ASKED_OR_NATURAL,
      gateProgress: 0,
      affect: COACHING_CLIENT_AFFECT.NEUTRAL,
      trust: 0.1,
      turnIndex: 1,
      lastTurnKey: "message-1",
      history: [],
    };
    const repository = createRepository({
      findState: jest.fn().mockResolvedValue(storedState),
    });
    const service = new CoachingStateService(repository);

    const preparation = await service.prepareTurn({
      threadId: "thread-1",
      learnerMessage: "You feel like nobody hears you.",
      turnKey: "message-1",
    });

    expect(preparation?.state.turnIndex).toBe(1);
    expect(repository.saveState).not.toHaveBeenCalled();
  });
});
