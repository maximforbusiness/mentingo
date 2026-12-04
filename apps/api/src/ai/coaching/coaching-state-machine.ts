import {
  COACHING_CLIENT_AFFECT,
  type CoachingClientAffect,
  type CoachingClientState,
  type CoachingCoachMove,
  COACHING_DISCLOSURE_GATE_ORDER,
  COACHING_GATE_RULE_DEFAULTS,
  DEFAULT_COACHING_DISCLOSURE_POLICY,
  type CoachingDisclosureGate,
  type CoachingDisclosurePolicy,
  type CoachingScenarioFact,
  type CoachingTurnRecord,
  getCoachingGateRank,
} from "@repo/shared";

/** Affect ladder from most closed to most open. */
const AFFECT_LADDER: readonly CoachingClientAffect[] = [
  COACHING_CLIENT_AFFECT.WITHDRAWN,
  COACHING_CLIENT_AFFECT.UPSET,
  COACHING_CLIENT_AFFECT.GUARDED,
  COACHING_CLIENT_AFFECT.NEUTRAL,
  COACHING_CLIENT_AFFECT.WARM,
];

const clampTrust = (value: number): number =>
  Math.min(1, Math.max(0, Math.round(value * 1000) / 1000));

const clampGateRank = (rank: number): number =>
  Math.min(COACHING_DISCLOSURE_GATE_ORDER.length - 1, Math.max(0, rank));

const gateAtRank = (rank: number): CoachingDisclosureGate =>
  COACHING_DISCLOSURE_GATE_ORDER[clampGateRank(rank)];

const shiftAffect = (affect: CoachingClientAffect, steps: number): CoachingClientAffect => {
  const index = AFFECT_LADDER.indexOf(affect);
  if (index < 0) return affect;

  return AFFECT_LADDER[Math.min(AFFECT_LADDER.length - 1, Math.max(0, index + steps))];
};

/**
 * Fills gaps in an authoring policy with the default rules. Authors may override nothing, a single
 * gate or a single regression rule; everything unspecified keeps the researched default behaviour.
 */
export const resolveDisclosurePolicy = (
  policy?: Partial<CoachingDisclosurePolicy> | null,
): CoachingDisclosurePolicy => ({
  version: policy?.version ?? DEFAULT_COACHING_DISCLOSURE_POLICY.version,
  startGate: policy?.startGate ?? DEFAULT_COACHING_DISCLOSURE_POLICY.startGate,
  gates: { ...DEFAULT_COACHING_DISCLOSURE_POLICY.gates, ...(policy?.gates ?? {}) },
  regressions: policy?.regressions?.length
    ? policy.regressions
    : DEFAULT_COACHING_DISCLOSURE_POLICY.regressions,
});

export const createInitialClientState = (input: {
  policy?: Partial<CoachingDisclosurePolicy> | null;
  affectStart?: CoachingClientAffect;
  trustStart?: number;
}): CoachingClientState => {
  const policy = resolveDisclosurePolicy(input.policy);

  return {
    gate: policy.startGate,
    gateProgress: 0,
    affect: input.affectStart ?? COACHING_CLIENT_AFFECT.GUARDED,
    trust: clampTrust(input.trustStart ?? 0),
    turnIndex: 0,
    history: [],
    lastTurnKey: undefined,
  };
};

export type ApplyCoachMoveInput = {
  state: CoachingClientState;
  move: CoachingCoachMove;
  policy?: Partial<CoachingDisclosurePolicy> | null;
  /** Identifier of the learner message, so a retried turn does not advance the client twice. */
  turnKey?: string;
};

export type ApplyCoachMoveResult = {
  state: CoachingClientState;
  /** True when the state was recomputed for this turn, false when the turn was already applied. */
  applied: boolean;
  /** Why the gate changed or held: `advance`, `streak`, `regress`, `rupture` or `hold`. */
  reason: string;
};

/**
 * Applies one coach move to the client state.
 *
 * Rules, in order:
 * 1. A regression move (advice, judgement, repeated probing, reassurance) moves the client back,
 *    costs trust and may change the affect. It also resets the progress toward the next gate.
 * 2. Otherwise, a move listed in the next gate's rule advances the progress counter. The gate opens
 *    when the counter reaches `consecutiveTurns`.
 * 3. Any other move keeps the progress counter as it is: the requirement is "N advancing moves
 *    without pressure", not "N turns in a row".
 *
 * Trust falls faster than it rises: a regression costs more than an advance earns, and the advance
 * streak restarts from zero, so the client never returns to the previous depth for free.
 */
export const applyCoachMove = ({
  state,
  move,
  policy: rawPolicy,
  turnKey,
}: ApplyCoachMoveInput): ApplyCoachMoveResult => {
  const policy = resolveDisclosurePolicy(rawPolicy);

  if (turnKey && state.lastTurnKey === turnKey) {
    return { state, applied: false, reason: "duplicate_turn" };
  }

  const regression = policy.regressions.find((rule) => rule.on.includes(move));
  const turn = state.turnIndex + 1;

  if (regression) {
    const currentRank = getCoachingGateRank(state.gate);
    const nextRank = clampGateRank(currentRank + regression.gateDelta);
    const affect = regression.affect ?? state.affect;
    const nextState: CoachingClientState = {
      ...state,
      gate: gateAtRank(nextRank),
      gateProgress: 0,
      affect,
      trust: clampTrust(state.trust + regression.trustDelta),
      turnIndex: turn,
      lastTurnKey: turnKey ?? state.lastTurnKey,
      history: [
        ...state.history,
        buildTurnRecord({
          turn,
          move,
          state: { ...state, gate: gateAtRank(nextRank), affect },
          reason: regression.isRupture ? `rupture:${move}` : `regress:${move}`,
        }),
      ],
    };

    return {
      state: nextState,
      applied: true,
      reason: regression.isRupture ? `rupture:${move}` : `regress:${move}`,
    };
  }

  const currentRank = getCoachingGateRank(state.gate);
  const nextGate = COACHING_DISCLOSURE_GATE_ORDER[currentRank + 1];
  const gateRule = nextGate ? policy.gates[nextGate] : undefined;

  if (gateRule && gateRule.advanceOn.includes(move)) {
    const gateProgress = state.gateProgress + 1;
    const advances = gateProgress >= gateRule.consecutiveTurns;
    const recoveryReached =
      gateProgress > 0 && gateProgress % COACHING_GATE_RULE_DEFAULTS.AFFECT_RECOVERY_TURNS === 0;

    const nextState: CoachingClientState = {
      ...state,
      gate: advances && nextGate ? nextGate : state.gate,
      gateProgress: advances ? 0 : gateProgress,
      affect: advances
        ? shiftAffect(state.affect, 1)
        : recoveryReached
          ? shiftAffect(state.affect, 1)
          : state.affect,
      trust: clampTrust(state.trust + COACHING_GATE_RULE_DEFAULTS.ADVANCE_TRUST_DELTA),
      turnIndex: turn,
      lastTurnKey: turnKey ?? state.lastTurnKey,
      history: [
        ...state.history,
        buildTurnRecord({
          turn,
          move,
          state: {
            ...state,
            gate: advances && nextGate ? nextGate : state.gate,
            affect: advances ? shiftAffect(state.affect, 1) : state.affect,
          },
          reason: advances
            ? `advance:${state.gate}->${nextGate ?? state.gate}`
            : `streak:${gateProgress}/${gateRule.consecutiveTurns}`,
        }),
      ],
    };

    return {
      state: nextState,
      applied: true,
      reason: advances
        ? `advance:${state.gate}->${nextGate ?? state.gate}`
        : `streak:${gateProgress}`,
    };
  }

  const nextState: CoachingClientState = {
    ...state,
    trust: clampTrust(state.trust + COACHING_GATE_RULE_DEFAULTS.NEUTRAL_TRUST_DELTA),
    turnIndex: turn,
    lastTurnKey: turnKey ?? state.lastTurnKey,
    history: [
      ...state.history,
      buildTurnRecord({
        turn,
        move,
        state,
        reason: `hold:${move}`,
      }),
    ],
  };

  return { state: nextState, applied: true, reason: `hold:${move}` };
};

const buildTurnRecord = (input: {
  turn: number;
  move: CoachingCoachMove;
  state: CoachingClientState;
  reason: string;
}): CoachingTurnRecord => ({
  turn: input.turn,
  move: input.move,
  gate: input.state.gate,
  gateProgress: input.state.gateProgress,
  affect: input.state.affect,
  trust: input.state.trust,
  reason: input.reason,
});

/**
 * Facts the character may speak in this turn: everything at or below the current gate, except facts
 * the author explicitly guarded against the move the coach just made.
 */
export const getVisibleFacts = (input: {
  state: CoachingClientState;
  move: CoachingCoachMove;
  facts: readonly CoachingScenarioFact[];
}): CoachingScenarioFact[] => {
  const currentRank = getCoachingGateRank(input.state.gate);

  const visibleFacts = input.facts.filter(
    (fact) =>
      getCoachingGateRank(fact.openAt) <= currentRank && !fact.guardOn?.includes(input.move),
  );

  return visibleFacts.sort(
    (first, second) => getCoachingGateRank(first.openAt) - getCoachingGateRank(second.openAt),
  );
};

/** Facts that stay hidden this turn, with the gate at which each one becomes sayable. */
export const getHiddenFacts = (input: {
  state: CoachingClientState;
  move: CoachingCoachMove;
  facts: readonly CoachingScenarioFact[];
}): CoachingScenarioFact[] => {
  const visibleIds = new Set(getVisibleFacts(input).map((fact) => fact.id));

  return input.facts.filter((fact) => !visibleIds.has(fact.id));
};
