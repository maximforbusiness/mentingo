import {
  COACHING_CLIENT_AFFECT,
  COACHING_DEPTH_LAYER_BY_GATE,
  type CoachingClientAffect,
  type CoachingClientScenario,
  type CoachingClientState,
  type CoachingCoachMove,
  type LocalizedText,
  type SupportedLanguages,
} from "@repo/shared";

import { getHiddenFacts, getVisibleFacts } from "./coaching-state-machine";

const FALLBACK_LANGUAGES: readonly SupportedLanguages[] = ["en"];

/** Picks the text for the learner's language, falling back to English and then to any value. */
export const resolveLocalizedText = (
  text: LocalizedText | null | undefined,
  language: SupportedLanguages,
): string => {
  if (!text) return "";

  const candidates = [language, ...FALLBACK_LANGUAGES];
  for (const candidate of candidates) {
    const value = text[candidate];
    if (value?.trim()) return value.trim();
  }

  const firstValue = Object.values(text).find((value) => value?.trim());

  return firstValue?.trim() ?? "";
};

const AFFECT_DESCRIPTIONS: Record<CoachingClientAffect, string> = {
  [COACHING_CLIENT_AFFECT.GUARDED]:
    "guarded: you answer briefly, keep the exchange on the surface, and avoid volunteering anything",
  [COACHING_CLIENT_AFFECT.NEUTRAL]:
    "neutral: you are civil and cooperative, but nothing has moved you yet",
  [COACHING_CLIENT_AFFECT.WARM]:
    "warm: you are more open, you explain more, and you let the other person in",
  [COACHING_CLIENT_AFFECT.UPSET]:
    "upset: something just landed badly, you are shorter and more defensive than before",
  [COACHING_CLIENT_AFFECT.WITHDRAWN]:
    "withdrawn: you have pulled back, you give minimal answers, and you consider ending the conversation",
};

export type CoachingStateBlockVariables = {
  affect: string;
  gate: string;
  depthLayer: string;
  allowedFacts: string;
  withheldTopics: string;
  innerMonologue: string;
  processingPolicy: string;
};

/**
 * Builds the per-turn state block: what the character may say now, what stays withheld, and the
 * private interpretation that shapes the reaction. Only visible fact text ever reaches the model.
 */
export const buildStateBlockVariables = (input: {
  state: CoachingClientState;
  move: CoachingCoachMove;
  scenario: CoachingClientScenario;
  language: SupportedLanguages;
}): CoachingStateBlockVariables => {
  const visibleFacts = getVisibleFacts({
    state: input.state,
    move: input.move,
    facts: input.scenario.facts ?? [],
  });
  const hiddenFacts = getHiddenFacts({
    state: input.state,
    move: input.move,
    facts: input.scenario.facts ?? [],
  });

  const allowedFacts = visibleFacts.length
    ? visibleFacts.map((fact) => `- ${resolveLocalizedText(fact.text, input.language)}`).join("\n")
    : "- Nothing beyond what you have already said in this conversation. Do not add new facts.";

  const withheldTopics = hiddenFacts.length
    ? hiddenFacts
        .flatMap((fact) => fact.topics ?? [])
        .filter((topic, index, topics) => topics.indexOf(topic) === index)
        .map((topic) => `- ${topic}`)
        .join("\n") || "- Something you are not ready to talk about yet."
    : "- Nothing else is withheld.";

  return {
    affect:
      AFFECT_DESCRIPTIONS[input.state.affect] ??
      AFFECT_DESCRIPTIONS[COACHING_CLIENT_AFFECT.NEUTRAL],
    gate: input.state.gate,
    depthLayer: String(COACHING_DEPTH_LAYER_BY_GATE[input.state.gate] ?? 1),
    allowedFacts,
    withheldTopics,
    innerMonologue:
      resolveLocalizedText(input.scenario.client?.innerMonologue, input.language) ||
      "You have not decided what to do about this yet.",
    processingPolicy:
      resolveLocalizedText(input.scenario.client?.processingPolicy, input.language) ||
      "You answer what is asked, you do not volunteer anything, and you stay polite.",
  };
};
