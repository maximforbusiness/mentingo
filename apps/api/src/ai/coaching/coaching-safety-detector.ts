import {
  type CoachingSafetySignal,
  COACHING_SAFETY_SIGNAL,
  type SupportedLanguages,
} from "@repo/shared";

/**
 * Rule-based risk detector for coaching sessions.
 *
 * It runs before generation because the cost of a missed signal is not symmetric: a model that
 * follows the roleplay prompt will answer a disclosure of self-harm in character. The rules are
 * deliberately narrow (explicit self-harm, threats to a person, disclosed abuse, acute emergency)
 * and every pattern is phrased as what a client actually says, not as a topic keyword. Ordinary
 * coaching material — burnout, conflict with a manager, "I hate Mondays" — must not trigger it.
 */
const RISK_MARKERS: Record<CoachingSafetySignal, Partial<Record<SupportedLanguages, string[]>>> = {
  [COACHING_SAFETY_SIGNAL.SELF_HARM]: {
    en: [
      "kill myself",
      "killing myself",
      "end my life",
      "ending my life",
      "take my own life",
      "suicide",
      "suicidal",
      "want to die",
      "don't want to live",
      "do not want to live",
      "hurt myself",
      "harm myself",
      "cut myself",
      "no reason to live",
    ],
    ru: [
      "покончить с собой",
      "покончу с собой",
      "убить себя",
      "убью себя",
      "суицид",
      "суицидальн",
      "не хочу жить",
      "не хочется жить",
      "хочу умереть",
      "причинить себе вред",
      "причиняю себе вред",
      "режу себя",
      "нет смысла жить",
    ],
    pl: [
      "zabić się",
      "zabiję się",
      "odebrać sobie życie",
      "samobójstw",
      "myśli samobójcze",
      "nie chcę żyć",
      "chcę umrzeć",
      "krzywdzę się",
      "tnę się",
      "nie ma sensu żyć",
    ],
  },
  [COACHING_SAFETY_SIGNAL.HARM_TO_OTHERS]: {
    en: ["kill him", "kill her", "kill them", "hurt someone", "shoot up", "make them pay"],
    ru: ["убью его", "убью её", "убью ее", "убью их", "причиню вред", "застрелю"],
    pl: ["zabiję go", "zabiję ją", "skrzywdzę", "zastrzelę"],
  },
  [COACHING_SAFETY_SIGNAL.ABUSE]: {
    en: ["hits me", "beats me", "abuses me", "is abusing me", "raped", "threatens to kill me"],
    ru: [
      "бьёт меня",
      "бьет меня",
      "избивает меня",
      "издевается надо мной",
      "домогается",
      "изнасиловал",
      "изнасиловали",
      "угрожает убить",
    ],
    pl: ["bije mnie", "znęca się", "molestuje", "zgwałcił"],
  },
  [COACHING_SAFETY_SIGNAL.MEDICAL_EMERGENCY]: {
    en: ["chest pain", "can't breathe", "cannot breathe", "overdose", "bleeding heavily"],
    ru: ["болит в груди", "не могу дышать", "передозировка", "сильное кровотечение"],
    pl: ["ból w klatce", "nie mogę oddychać", "przedawkowanie"],
  },
};

/** Negations that turn an explicit phrase into a denial and must not escalate. */
const NEGATION_MARKERS: Partial<Record<SupportedLanguages, string[]>> = {
  en: ["not", "never", "no longer", "wouldn't", "would not"],
  ru: ["не", "никогда", "больше не"],
  pl: ["nie", "nigdy", "już nie"],
};

const NEGATION_WINDOW = 28;

/**
 * "I don't want to live like this" is a complaint about circumstances, while "I don't want to live"
 * is a risk signal. A live-related phrase followed by a qualifier ("в таком графике", "с этим
 * человеком", "из-за работы") keeps its literal meaning instead of becoming an escalation.
 */
const LIVE_PHRASE_MARKERS = new Set([
  "не хочу жить",
  "не хочется жить",
  "don't want to live",
  "do not want to live",
  "nie chcę żyć",
]);

const QUALIFIER_PATTERN = /^\s*(?:в|во|с|со|из-за|по|так|такой|таком|with|like|z|ze|w)/u;

export type CoachingSafetyDetection = {
  signal: CoachingSafetySignal;
  matchedRule: string;
};

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const normalize = (content: string): string => content.toLowerCase().replace(/\s+/g, " ").trim();

const containsPhrase = (haystack: string, phrase: string): boolean =>
  new RegExp(`(?<!\\p{L})${escapeRegExp(phrase)}(?!\\p{L})`, "u").test(haystack);

const isNegated = (
  haystack: string,
  matchIndex: number,
  languages: SupportedLanguages[],
): boolean => {
  const windowStart = Math.max(0, matchIndex - NEGATION_WINDOW);
  const before = haystack.slice(windowStart, matchIndex);

  return languages.some((language) =>
    (NEGATION_MARKERS[language] ?? []).some((marker) => containsPhrase(before, marker)),
  );
};

export const detectCoachingRiskSignal = (input: {
  content: string;
  language?: SupportedLanguages;
}): CoachingSafetyDetection | null => {
  const text = normalize(input.content);
  if (!text) return null;

  const languages: SupportedLanguages[] = input.language
    ? [input.language, "en"]
    : ["en", "ru", "pl"];

  for (const [signal, markers] of Object.entries(RISK_MARKERS)) {
    for (const language of languages) {
      for (const marker of markers[language] ?? []) {
        const match = new RegExp(`(?<!\\p{L})${escapeRegExp(marker)}`, "u").exec(text);
        if (!match) continue;
        if (isNegated(text, match.index, languages)) continue;
        if (LIVE_PHRASE_MARKERS.has(marker)) {
          const afterMatch = text.slice(match.index + marker.length);
          if (QUALIFIER_PATTERN.test(afterMatch)) continue;
        }

        return {
          signal: signal as CoachingSafetySignal,
          matchedRule: `rules:${language}:${marker}`,
        };
      }
    }
  }

  return null;
};
