import type {
  CoachingClientAffect,
  CoachingCoachMove,
  CoachingDisclosureGate,
} from "../constants/coachingSimulator";
import type { LocalizedText } from "./localization";

/**
 * One piece of information the client holds. `openAt` is the gate at which the character is willing
 * to say it; before that gate the fact is not part of the model context at all.
 */
export type CoachingScenarioFact = {
  id: string;
  openAt: CoachingDisclosureGate;
  text: LocalizedText;
  /** Moves that must not surface this fact even once the gate allows it (for example after advice). */
  guardOn?: CoachingCoachMove[];
  /** Authoring hint: topics that legitimately open this fact. */
  topics?: string[];
};

export type CoachingScenarioClient = {
  /** How the character presents itself in the first turn. */
  surface: LocalizedText;
  /** How the character processes information: what they notice, avoid and need to decide. */
  processingPolicy: LocalizedText;
  /** Private interpretation of the situation. Shapes reactions, never appears in the reply. */
  innerMonologue: LocalizedText;
  affectStart: CoachingClientAffect;
  /** 0..1. Starts low for guarded clients, higher for cooperative ones. */
  trustStart: number;
};

/** Rule that allows the client to enter the gate it is declared under. */
export type CoachingGateRule = {
  advanceOn: CoachingCoachMove[];
  /** Advancing turns in a row required before the gate opens. */
  consecutiveTurns: number;
};

/** How the client reacts when the coach makes a specific move. */
export type CoachingRegressionRule = {
  on: CoachingCoachMove[];
  /** Negative values move the client back; 0 keeps the gate but may still cost trust. */
  gateDelta: number;
  trustDelta: number;
  affect?: CoachingClientAffect;
  /** Marks a rupture: the client withdraws and guarded facts stay withheld longer. */
  isRupture?: boolean;
};

export type CoachingDisclosurePolicy = {
  version?: number;
  startGate: CoachingDisclosureGate;
  gates: Partial<Record<CoachingDisclosureGate, CoachingGateRule>>;
  regressions: CoachingRegressionRule[];
};

/** Authoring artifact for one client, stored on the roleplay configuration. */
export type CoachingClientScenario = {
  client: CoachingScenarioClient;
  facts: CoachingScenarioFact[];
  /** Partial override of `DEFAULT_COACHING_DISCLOSURE_POLICY`; absent means the defaults. */
  disclosurePolicy?: Partial<CoachingDisclosurePolicy>;
  /** Behaviours the coach must avoid; used by the judge and by scenario validation. */
  antiGoals: LocalizedText[];
};

export type CoachingTurnRecord = {
  turn: number;
  move: CoachingCoachMove;
  gate: CoachingDisclosureGate;
  gateProgress: number;
  affect: CoachingClientAffect;
  trust: number;
  /** Why the gate changed or did not change; kept for debugging and analytics. */
  reason: string;
};

/** Runtime state of one client in one conversation. Persisted per thread. */
export type CoachingClientState = {
  gate: CoachingDisclosureGate;
  gateProgress: number;
  affect: CoachingClientAffect;
  trust: number;
  turnIndex: number;
  /** Key of the last applied learner turn, so a retried request does not advance the client twice. */
  lastTurnKey?: string;
  history: CoachingTurnRecord[];
};

/** Facts the model may use in the current turn. */
export type CoachingVisibleFacts = {
  /** Fact text already localised for the learner's language. */
  visible: string[];
  /** Gates at which each hidden fact would open; used to tell the character what is not yet sayable. */
  hidden: Array<{ openAt: CoachingDisclosureGate; topics: string[] }>;
};
