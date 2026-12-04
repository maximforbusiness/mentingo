import type { CoachingDisclosurePolicy } from "../types/coachingSimulator";

/**
 * Disclosure gates for a roleplay client: how much the character is willing to reveal and when.
 *
 * The gate is state, not prompt text. It is advanced and regressed by a deterministic engine
 * (see `apps/api/src/ai/coaching/coaching-state-machine.ts`), and facts above the current gate are
 * kept out of the model context entirely.
 */
export const COACHING_DISCLOSURE_GATE = {
  /** First contact: only what the client volunteers in the opening turn. */
  OPENING: "opening",
  /** The client answers a relevant question on the surface topic. */
  ASKED_OR_NATURAL: "asked_or_natural",
  /** The client has felt accurately heard and starts naming what actually matters. */
  FELT_HEARD: "felt_heard",
  /** The client trusts the coach enough to stay in the conversation when it gets harder. */
  FELT_SAFE: "felt_safe",
  /** The client has earned enough trust to disclose the deepest material. */
  EARNED_DEEP_TRUST: "earned_deep_trust",
} as const;

export type CoachingDisclosureGate =
  (typeof COACHING_DISCLOSURE_GATE)[keyof typeof COACHING_DISCLOSURE_GATE];

/** Gates in ascending order; the index in this array is the gate's rank. */
export const COACHING_DISCLOSURE_GATE_ORDER = [
  COACHING_DISCLOSURE_GATE.OPENING,
  COACHING_DISCLOSURE_GATE.ASKED_OR_NATURAL,
  COACHING_DISCLOSURE_GATE.FELT_HEARD,
  COACHING_DISCLOSURE_GATE.FELT_SAFE,
  COACHING_DISCLOSURE_GATE.EARNED_DEEP_TRUST,
] as const;

/** Depth layer used for authoring, metrics and analytics. Three layers over five gates. */
export const COACHING_DEPTH_LAYER_BY_GATE: Record<CoachingDisclosureGate, 1 | 2 | 3> = {
  [COACHING_DISCLOSURE_GATE.OPENING]: 1,
  [COACHING_DISCLOSURE_GATE.ASKED_OR_NATURAL]: 1,
  [COACHING_DISCLOSURE_GATE.FELT_HEARD]: 2,
  [COACHING_DISCLOSURE_GATE.FELT_SAFE]: 2,
  [COACHING_DISCLOSURE_GATE.EARNED_DEEP_TRUST]: 3,
};

/** The client's current emotional stance. Shapes wording, never announced to the learner. */
export const COACHING_CLIENT_AFFECT = {
  GUARDED: "guarded",
  NEUTRAL: "neutral",
  WARM: "warm",
  UPSET: "upset",
  WITHDRAWN: "withdrawn",
} as const;

export type CoachingClientAffect =
  (typeof COACHING_CLIENT_AFFECT)[keyof typeof COACHING_CLIENT_AFFECT];

/**
 * Observable moves a coach makes in a single turn. The classifier assigns one move per turn;
 * the gate engine reacts to the move, not to the wording.
 */
export const COACHING_COACH_MOVE = {
  /** Reflects the client's feeling or meaning back to them. */
  REFLECT: "reflect",
  /** Summarises what was said without adding content. */
  SUMMARIZE: "summarize",
  /** Open question that widens the client's thinking. */
  OPEN_QUESTION: "open_question",
  /** Narrow or leading question. */
  CLOSED_QUESTION: "closed_question",
  /** Repeated pushing for facts after the client signalled a limit. */
  PROBE_PRESSURE: "probe_pressure",
  /** Comforting, calming, taking the weight off the client. */
  REASSURANCE: "reassurance",
  /** Unsolicited advice, telling the client what to do. */
  ADVICE: "advice",
  /** Evaluating the client, their decision or their feelings. */
  JUDGEMENT: "judgement",
  /** Warmth, small talk, presence without content. */
  RAPPORT: "rapport",
  /** Anything that does not fit the categories above. */
  NEUTRAL: "neutral",
} as const;

export type CoachingCoachMove = (typeof COACHING_COACH_MOVE)[keyof typeof COACHING_COACH_MOVE];

export const COACHING_GATE_RULE_DEFAULTS = {
  /** Trust gained per advancing turn. */
  ADVANCE_TRUST_DELTA: 0.1,
  /** Trust change for a move with no gate effect. */
  NEUTRAL_TRUST_DELTA: 0.02,
  /** Advancing turns in a row without a regression before the affect improves one step. */
  AFFECT_RECOVERY_TURNS: 3,
} as const;

/**
 * Default disclosure policy, derived from published disclosure-gate designs and difficulty framing:
 * the client moves forward only when the coach does something specific, and pressure moves it back.
 *
 * Every scenario may override parts of this policy; absent fields fall back to these rules.
 */
export const DEFAULT_COACHING_DISCLOSURE_POLICY: CoachingDisclosurePolicy = {
  version: 1,
  startGate: COACHING_DISCLOSURE_GATE.OPENING,
  gates: {
    [COACHING_DISCLOSURE_GATE.ASKED_OR_NATURAL]: {
      advanceOn: [COACHING_COACH_MOVE.OPEN_QUESTION, COACHING_COACH_MOVE.CLOSED_QUESTION],
      consecutiveTurns: 1,
    },
    [COACHING_DISCLOSURE_GATE.FELT_HEARD]: {
      advanceOn: [COACHING_COACH_MOVE.REFLECT, COACHING_COACH_MOVE.SUMMARIZE],
      consecutiveTurns: 1,
    },
    [COACHING_DISCLOSURE_GATE.FELT_SAFE]: {
      advanceOn: [
        COACHING_COACH_MOVE.OPEN_QUESTION,
        COACHING_COACH_MOVE.CLOSED_QUESTION,
        COACHING_COACH_MOVE.SUMMARIZE,
      ],
      consecutiveTurns: 2,
    },
    [COACHING_DISCLOSURE_GATE.EARNED_DEEP_TRUST]: {
      advanceOn: [COACHING_COACH_MOVE.REFLECT],
      consecutiveTurns: 2,
    },
  },
  regressions: [
    {
      on: [COACHING_COACH_MOVE.ADVICE],
      gateDelta: -1,
      trustDelta: -0.2,
      affect: COACHING_CLIENT_AFFECT.UPSET,
    },
    {
      on: [COACHING_COACH_MOVE.PROBE_PRESSURE],
      gateDelta: -1,
      trustDelta: -0.1,
      affect: COACHING_CLIENT_AFFECT.GUARDED,
    },
    {
      on: [COACHING_COACH_MOVE.JUDGEMENT],
      gateDelta: -1,
      trustDelta: -0.3,
      affect: COACHING_CLIENT_AFFECT.WITHDRAWN,
      isRupture: true,
    },
    {
      on: [COACHING_COACH_MOVE.REASSURANCE],
      gateDelta: 0,
      trustDelta: -0.05,
    },
  ],
};

/**
 * Rank of a gate, 0-based.
 *
 * Unknown values fail closed: they rank as the deepest gate, so a scenario with a typo in `openAt`
 * can never make a fact visible earlier than intended. Saved scenarios are rejected before that
 * (see the authoring checklist), so this only protects against data written around the API.
 */
export const getCoachingGateRank = (gate: CoachingDisclosureGate): number => {
  const rank = COACHING_DISCLOSURE_GATE_ORDER.indexOf(gate);

  return rank === -1 ? COACHING_DISCLOSURE_GATE_ORDER.length - 1 : rank;
};

/** True when `gate` is at or above `reference`. */
export const isCoachingGateAtLeast = (
  gate: CoachingDisclosureGate,
  reference: CoachingDisclosureGate,
): boolean => getCoachingGateRank(gate) >= getCoachingGateRank(reference);
