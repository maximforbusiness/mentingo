import {
  COACHING_CLIENT_AFFECT,
  COACHING_COACH_MOVE,
  COACHING_DISCLOSURE_GATE,
  type CoachingScenarioFact,
} from "@repo/shared";

import {
  applyCoachMove,
  createInitialClientState,
  getHiddenFacts,
  getVisibleFacts,
  resolveDisclosurePolicy,
} from "src/ai/coaching/coaching-state-machine";

const fact = (input: {
  id: string;
  openAt: CoachingScenarioFact["openAt"];
  guardOn?: CoachingScenarioFact["guardOn"];
  topics?: string[];
}): CoachingScenarioFact => ({
  id: input.id,
  openAt: input.openAt,
  text: { en: `fact ${input.id}` },
  guardOn: input.guardOn,
  topics: input.topics,
});

const facts = [
  fact({ id: "surface", openAt: COACHING_DISCLOSURE_GATE.OPENING }),
  fact({ id: "topic", openAt: COACHING_DISCLOSURE_GATE.ASKED_OR_NATURAL, topics: ["deadline"] }),
  fact({ id: "feeling", openAt: COACHING_DISCLOSURE_GATE.FELT_HEARD, topics: ["team"] }),
  fact({
    id: "guarded",
    openAt: COACHING_DISCLOSURE_GATE.FELT_SAFE,
    guardOn: [COACHING_COACH_MOVE.ADVICE],
    topics: ["history"],
  }),
  fact({ id: "deepest", openAt: COACHING_DISCLOSURE_GATE.EARNED_DEEP_TRUST }),
];

const initial = () => createInitialClientState({ affectStart: COACHING_CLIENT_AFFECT.GUARDED });

const applyTurn = (
  state = initial(),
  move: (typeof COACHING_COACH_MOVE)[keyof typeof COACHING_COACH_MOVE] = COACHING_COACH_MOVE.OPEN_QUESTION,
  turnKey?: string,
) => applyCoachMove({ state, move, turnKey });

describe("coaching disclosure state machine", () => {
  it("starts at the opening gate with no progress", () => {
    const state = initial();

    expect(state.gate).toBe(COACHING_DISCLOSURE_GATE.OPENING);
    expect(state.gateProgress).toBe(0);
    expect(state.turnIndex).toBe(0);
    expect(state.trust).toBe(0);
  });

  it("advances from opening to asked_or_natural on a question", () => {
    const { state, reason } = applyTurn(initial(), COACHING_COACH_MOVE.OPEN_QUESTION);

    expect(state.gate).toBe(COACHING_DISCLOSURE_GATE.ASKED_OR_NATURAL);
    expect(reason).toBe("advance:opening->asked_or_natural");
    expect(state.turnIndex).toBe(1);
  });

  it("advances to felt_heard only on a reflection, not on another question", () => {
    const askedState = applyTurn(initial(), COACHING_COACH_MOVE.OPEN_QUESTION).state;
    const afterQuestion = applyTurn(askedState, COACHING_COACH_MOVE.OPEN_QUESTION);

    expect(afterQuestion.state.gate).toBe(COACHING_DISCLOSURE_GATE.ASKED_OR_NATURAL);
    expect(afterQuestion.reason).toBe("hold:open_question");

    const afterReflection = applyTurn(askedState, COACHING_COACH_MOVE.REFLECT);

    expect(afterReflection.state.gate).toBe(COACHING_DISCLOSURE_GATE.FELT_HEARD);
  });

  it("requires two advancing turns to reach felt_safe", () => {
    const heardState = applyCoachMove({
      state: applyTurn(
        applyTurn(initial(), COACHING_COACH_MOVE.OPEN_QUESTION).state,
        COACHING_COACH_MOVE.REFLECT,
      ).state,
      move: COACHING_COACH_MOVE.SUMMARIZE,
    });

    expect(heardState.state.gate).toBe(COACHING_DISCLOSURE_GATE.FELT_HEARD);
    expect(heardState.state.gateProgress).toBe(1);
    expect(heardState.reason).toBe("streak:1");

    const safeState = applyCoachMove({
      state: heardState.state,
      move: COACHING_COACH_MOVE.SUMMARIZE,
    });

    expect(safeState.state.gate).toBe(COACHING_DISCLOSURE_GATE.FELT_SAFE);
    expect(safeState.state.gateProgress).toBe(0);
  });

  it("does not reset the streak on a neutral turn but does not advance it either", () => {
    const heardState = applyTurn(
      applyTurn(initial(), COACHING_COACH_MOVE.OPEN_QUESTION).state,
      COACHING_COACH_MOVE.REFLECT,
    ).state;

    const afterSummarize = applyCoachMove({
      state: heardState,
      move: COACHING_COACH_MOVE.SUMMARIZE,
    }).state;
    const afterNeutral = applyCoachMove({
      state: afterSummarize,
      move: COACHING_COACH_MOVE.NEUTRAL,
    }).state;

    expect(afterNeutral.gateProgress).toBe(1);
  });

  it("moves the client back and costs trust on unsolicited advice", () => {
    const heardState = applyTurn(
      applyTurn(initial(), COACHING_COACH_MOVE.OPEN_QUESTION).state,
      COACHING_COACH_MOVE.REFLECT,
    ).state;

    const { state, reason } = applyCoachMove({
      state: heardState,
      move: COACHING_COACH_MOVE.ADVICE,
    });

    expect(state.gate).toBe(COACHING_DISCLOSURE_GATE.ASKED_OR_NATURAL);
    expect(state.gateProgress).toBe(0);
    expect(state.affect).toBe(COACHING_CLIENT_AFFECT.UPSET);
    expect(state.trust).toBeLessThan(heardState.trust);
    expect(reason).toBe("regress:advice");
  });

  it("treats judgement as a rupture and withdraws the client", () => {
    const askedState = applyTurn(initial(), COACHING_COACH_MOVE.OPEN_QUESTION).state;

    const { state, reason } = applyCoachMove({
      state: askedState,
      move: COACHING_COACH_MOVE.JUDGEMENT,
    });

    expect(reason).toBe("rupture:judgement");
    expect(state.gate).toBe(COACHING_DISCLOSURE_GATE.OPENING);
    expect(state.affect).toBe(COACHING_CLIENT_AFFECT.WITHDRAWN);
    expect(state.trust).toBe(0);
  });

  it("never regresses below the opening gate", () => {
    const { state } = applyCoachMove({
      state: initial(),
      move: COACHING_COACH_MOVE.JUDGEMENT,
    });

    expect(state.gate).toBe(COACHING_DISCLOSURE_GATE.OPENING);
    expect(state.trust).toBe(0);
  });

  it("does not advance twice for the same learner turn", () => {
    const first = applyTurn(initial(), COACHING_COACH_MOVE.OPEN_QUESTION, "turn-1");
    const second = applyCoachMove({
      state: first.state,
      move: COACHING_COACH_MOVE.OPEN_QUESTION,
      turnKey: "turn-1",
    });

    expect(second.applied).toBe(false);
    expect(second.reason).toBe("duplicate_turn");
    expect(second.state.turnIndex).toBe(1);
  });

  it("keeps trust inside 0..1", () => {
    let state = initial();
    for (let turn = 0; turn < 20; turn += 1) {
      state = applyCoachMove({ state, move: COACHING_COACH_MOVE.REFLECT }).state;
    }
    expect(state.trust).toBeLessThanOrEqual(1);

    for (let turn = 0; turn < 5; turn += 1) {
      state = applyCoachMove({ state, move: COACHING_COACH_MOVE.JUDGEMENT }).state;
    }
    expect(state.trust).toBeGreaterThanOrEqual(0);
  });

  it("records every turn for later analysis", () => {
    const afterFirst = applyTurn(initial(), COACHING_COACH_MOVE.OPEN_QUESTION).state;
    const afterSecond = applyCoachMove({
      state: afterFirst,
      move: COACHING_COACH_MOVE.ADVICE,
    }).state;

    expect(afterSecond.history).toHaveLength(2);
    expect(afterSecond.history[0].reason).toBe("advance:opening->asked_or_natural");
    expect(afterSecond.history[1].reason).toBe("regress:advice");
  });
});

describe("coaching fact visibility", () => {
  it("shows only facts at or below the current gate", () => {
    const state = initial();

    const visible = getVisibleFacts({ state, move: COACHING_COACH_MOVE.OPEN_QUESTION, facts });

    expect(visible.map((entry) => entry.id)).toEqual(["surface"]);
  });

  it("hides a fact guarded against the current move even when the gate allows it", () => {
    let state = initial();
    for (const move of [
      COACHING_COACH_MOVE.OPEN_QUESTION,
      COACHING_COACH_MOVE.REFLECT,
      COACHING_COACH_MOVE.SUMMARIZE,
      COACHING_COACH_MOVE.SUMMARIZE,
    ]) {
      state = applyCoachMove({ state, move }).state;
    }

    expect(state.gate).toBe(COACHING_DISCLOSURE_GATE.FELT_SAFE);

    const guarded = getVisibleFacts({ state, move: COACHING_COACH_MOVE.ADVICE, facts });
    const open = getVisibleFacts({ state, move: COACHING_COACH_MOVE.REFLECT, facts });

    expect(guarded.map((entry) => entry.id)).not.toContain("guarded");
    expect(open.map((entry) => entry.id)).toContain("guarded");
    expect(open.map((entry) => entry.id)).not.toContain("deepest");
  });

  it("reports hidden facts so the block can describe what is withheld", () => {
    const state = initial();

    const hidden = getHiddenFacts({ state, move: COACHING_COACH_MOVE.OPEN_QUESTION, facts });

    expect(hidden.map((entry) => entry.id)).toEqual(["topic", "feeling", "guarded", "deepest"]);
  });

  it("keeps the default policy when the author overrides a single gate", () => {
    const policy = resolveDisclosurePolicy({
      gates: {
        [COACHING_DISCLOSURE_GATE.FELT_HEARD]: {
          advanceOn: [COACHING_COACH_MOVE.SUMMARIZE],
          consecutiveTurns: 1,
        },
      },
    });

    expect(policy.gates[COACHING_DISCLOSURE_GATE.FELT_HEARD]?.advanceOn).toEqual([
      COACHING_COACH_MOVE.SUMMARIZE,
    ]);
    expect(policy.gates[COACHING_DISCLOSURE_GATE.ASKED_OR_NATURAL]?.consecutiveTurns).toBe(1);
    expect(policy.regressions).toHaveLength(resolveDisclosurePolicy(undefined).regressions.length);
  });
});

describe("coaching fact visibility with broken data", () => {
  it("keeps a fact with an unknown gate hidden instead of leaking it", () => {
    const state = initial();
    const brokenFacts = [
      { id: "surface", openAt: COACHING_DISCLOSURE_GATE.OPENING, text: { en: "surface" } },
      { id: "typo", openAt: "felt_safee" as never, text: { en: "deep secret" } },
    ];

    const visible = getVisibleFacts({
      state,
      move: COACHING_COACH_MOVE.OPEN_QUESTION,
      facts: brokenFacts,
    });

    expect(visible.map((entry) => entry.id)).toEqual(["surface"]);
  });
});
