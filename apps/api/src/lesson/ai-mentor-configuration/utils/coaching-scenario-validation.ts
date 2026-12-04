import {
  COACHING_CLIENT_AFFECT,
  COACHING_COACH_MOVE,
  COACHING_DISCLOSURE_GATE,
  COACHING_DISCLOSURE_GATE_ORDER,
  getCoachingGateRank,
  type CoachingClientScenario,
  type CoachingDisclosurePolicy,
  type CoachingScenarioFact,
  type LocalizedText,
} from "@repo/shared";

/**
 * Authoring checklist from the design document (§4.1), enforced on the server so a scenario saved
 * through the API is at least structurally playable. These are not quality judgements: a scenario
 * that passes still has to be tested with real coaches.
 */
export const COACHING_SCENARIO_MIN_FACTS = 3;
export const COACHING_SCENARIO_MAX_FACTS = 5;

export type CoachingScenarioIssueKey =
  | "aiMentorConfiguration.errors.coaching.factCount"
  | "aiMentorConfiguration.errors.coaching.factTextRequired"
  | "aiMentorConfiguration.errors.coaching.duplicateFactId"
  | "aiMentorConfiguration.errors.coaching.missingDeepFact"
  | "aiMentorConfiguration.errors.coaching.missingGuardedFact"
  | "aiMentorConfiguration.errors.coaching.innerMonologueLeak"
  | "aiMentorConfiguration.errors.coaching.clientTextRequired"
  | "aiMentorConfiguration.errors.coaching.unknownGate"
  | "aiMentorConfiguration.errors.coaching.unknownMove"
  | "aiMentorConfiguration.errors.coaching.unknownAffect"
  | "aiMentorConfiguration.errors.coaching.invalidTrust";

const hasText = (text: LocalizedText | undefined): boolean =>
  Boolean(
    text &&
      Object.values(text).some((value) => typeof value === "string" && value.trim().length > 0),
  );

const normalizedTexts = (text: LocalizedText | undefined): string[] =>
  Object.values(text ?? {})
    .filter((value): value is string => typeof value === "string")
    .map((value) =>
      value
        .trim()
        .toLowerCase()
        .replace(/[.!?…]+$/, ""),
    )
    .filter(Boolean);

const GATES = new Set<string>(COACHING_DISCLOSURE_GATE_ORDER);
const MOVES = new Set<string>(Object.values(COACHING_COACH_MOVE));
const AFFECTS = new Set<string>(Object.values(COACHING_CLIENT_AFFECT));

const hasUnknownGate = (scenario: CoachingClientScenario): boolean =>
  (scenario.facts ?? []).some((fact) => !GATES.has(fact.openAt)) ||
  Boolean(
    scenario.disclosurePolicy?.startGate && !GATES.has(scenario.disclosurePolicy.startGate),
  ) ||
  Object.keys(scenario.disclosurePolicy?.gates ?? {}).some((gate) => !GATES.has(gate));

const hasUnknownMove = (policy: Partial<CoachingDisclosurePolicy> | undefined): boolean => {
  if (!policy) return false;

  const gateRules = Object.values(policy.gates ?? {});
  const movesInGates = gateRules.flatMap((rule) => rule.advanceOn ?? []);
  const movesInRegressions = (policy.regressions ?? []).flatMap((rule) => rule.on ?? []);

  return [...movesInGates, ...movesInRegressions].some((move) => !MOVES.has(move));
};

/** Facts at or past `felt_safe` are the material the client only shares after real trust. */
const isDeepFact = (fact: CoachingScenarioFact): boolean =>
  getCoachingGateRank(fact.openAt) >= getCoachingGateRank(COACHING_DISCLOSURE_GATE.FELT_SAFE);

/**
 * Returns the first problem with a scenario, or null when it is acceptable.
 * Only the first issue is returned: the admin form shows one message at a time.
 */
export const findCoachingScenarioIssue = (
  scenario: CoachingClientScenario,
): CoachingScenarioIssueKey | null => {
  if (!hasText(scenario.client?.surface))
    return "aiMentorConfiguration.errors.coaching.clientTextRequired";
  if (!hasText(scenario.client?.processingPolicy))
    return "aiMentorConfiguration.errors.coaching.clientTextRequired";
  if (!hasText(scenario.client?.innerMonologue))
    return "aiMentorConfiguration.errors.coaching.clientTextRequired";

  const facts = scenario.facts ?? [];

  if (facts.length < COACHING_SCENARIO_MIN_FACTS || facts.length > COACHING_SCENARIO_MAX_FACTS) {
    return "aiMentorConfiguration.errors.coaching.factCount";
  }

  const ids = new Set<string>();
  for (const fact of facts) {
    const id = fact.id?.trim();
    if (!id) return "aiMentorConfiguration.errors.coaching.duplicateFactId";
    if (ids.has(id)) return "aiMentorConfiguration.errors.coaching.duplicateFactId";
    ids.add(id);

    if (!hasText(fact.text)) return "aiMentorConfiguration.errors.coaching.factTextRequired";
  }

  if (hasUnknownGate(scenario)) return "aiMentorConfiguration.errors.coaching.unknownGate";
  if (!AFFECTS.has(scenario.client?.affectStart))
    return "aiMentorConfiguration.errors.coaching.unknownAffect";
  if (
    typeof scenario.client?.trustStart !== "number" ||
    scenario.client.trustStart < 0 ||
    scenario.client.trustStart > 1
  )
    return "aiMentorConfiguration.errors.coaching.invalidTrust";
  if ((facts ?? []).some((fact) => (fact.guardOn ?? []).some((move) => !MOVES.has(move))))
    return "aiMentorConfiguration.errors.coaching.unknownMove";
  if (hasUnknownMove(scenario.disclosurePolicy))
    return "aiMentorConfiguration.errors.coaching.unknownMove";

  if (!facts.some(isDeepFact)) return "aiMentorConfiguration.errors.coaching.missingDeepFact";
  if (!facts.some((fact) => fact.guardOn?.length))
    return "aiMentorConfiguration.errors.coaching.missingGuardedFact";

  const monologue = normalizedTexts(scenario.client?.innerMonologue).join(" ");
  const leaks = facts.some((fact) =>
    normalizedTexts(fact.text).some((text) => monologue.includes(text)),
  );

  if (leaks) return "aiMentorConfiguration.errors.coaching.innerMonologueLeak";

  return null;
};
