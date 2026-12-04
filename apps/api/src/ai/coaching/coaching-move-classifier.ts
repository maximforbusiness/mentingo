import { type CoachingCoachMove, COACHING_COACH_MOVE, type SupportedLanguages } from "@repo/shared";

/**
 * Lexical cues for the rule-based coach-move classifier.
 *
 * The classifier is deliberately rule-based and deterministic: the gate engine must be testable
 * without a model, and a wrong classification silently punishes a coach. A model-backed classifier
 * can be added later behind the same interface, but only after these rules are measured against
 * recorded sessions.
 */
const MOVE_CUES = {
  judgement: {
    en: [
      "that's wrong",
      "that is wrong",
      "you're wrong",
      "you are wrong",
      "you should have",
      "you shouldn't have",
      "that's not true",
      "that's an excuse",
      "you failed to",
      "you always",
      "you never",
    ],
    ru: [
      "ты неправ",
      "ты неправа",
      "это неправильно",
      "ты ошибаешься",
      "ты должен был",
      "ты должна была",
      "это отговорка",
      "так нельзя",
      "ты всегда",
      "ты никогда",
    ],
    pl: [
      "nie masz racji",
      "to nieprawda",
      "myli się pan",
      "myli się pani",
      "to wymówka",
      "zawsze",
      "nigdy",
    ],
  },
  advice: {
    en: [
      "you should",
      "you need to",
      "you have to",
      "you must",
      "i'd recommend",
      "i recommend",
      "why don't you",
      "the best way is",
      "you could just",
      "let me tell you what to do",
    ],
    ru: [
      "тебе нужно",
      "тебе надо",
      "ты должен",
      "ты должна",
      "я бы посоветовал",
      "я бы посоветовала",
      "я бы рекомендовал",
      "я бы рекомендовала",
      "советую",
      "попробуй",
      "лучше всего",
      "я бы на твоём месте",
      "я бы на твоем месте",
      "почему бы тебе не",
    ],
    pl: [
      "powinieneś",
      "powinnaś",
      "musisz",
      "musi pan",
      "musi pani",
      "radzę",
      "polecam",
      "spróbuj",
      "najlepiej",
    ],
  },
  probe_pressure: {
    en: [
      "just tell me",
      "answer the question",
      "you didn't answer",
      "i asked you",
      "stop avoiding",
    ],
    ru: [
      "просто скажи",
      "ответь на вопрос",
      "ты не ответил",
      "ты не ответила",
      "я спросил",
      "я спросила",
      "хватит уходить",
      "не увиливай",
    ],
    pl: [
      "proszę odpowiedzieć",
      "nie odpowiedział",
      "nie odpowiedziała",
      "pytałem",
      "pytałam",
      "proszę nie unikać",
    ],
  },
  reassurance: {
    en: [
      "don't worry",
      "it's okay",
      "it will be fine",
      "everything will be",
      "no need to",
      "calm down",
      "it's not your fault",
    ],
    ru: [
      "не переживай",
      "не волнуйся",
      "всё будет хорошо",
      "все будет хорошо",
      "не нужно",
      "успокойся",
      "это не твоя вина",
      "не расстраивайся",
    ],
    pl: [
      "nie martw się",
      "proszę się nie denerwować",
      "wszystko będzie dobrze",
      "spokojnie",
      "to nie twoja wina",
    ],
  },
  reflect: {
    en: [
      "you feel",
      "you're feeling",
      "it sounds like",
      "what i hear is",
      "you seem",
      "it feels as if",
    ],
    ru: [
      "ты чувствуешь",
      "вы чувствуете",
      "ты ощущаешь",
      "звучит так, будто",
      "мне слышится",
      "похоже, ты",
      "как будто ты",
    ],
    pl: ["czujesz", "słyszę, że", "brzmi jak", "wygląda na to, że"],
  },
  summarize: {
    en: [
      "to sum up",
      "let me summarise",
      "let me summarize",
      "if i understand",
      "let me recap",
      "so far",
    ],
    ru: [
      "подытожим",
      "подытожу",
      "резюмирую",
      "если я правильно понял",
      "если я правильно поняла",
      "итак,",
    ],
    pl: ["podsumowując", "jeśli dobrze rozumiem", "reasumując"],
  },
} as const;

const OPEN_QUESTION_CUES: Partial<Record<SupportedLanguages, readonly string[]>> = {
  en: ["what", "how", "why", "tell me", "what would", "in what way"],
  ru: ["что", "как", "почему", "расскажи", "расскажите", "каким образом"],
  pl: ["co", "jak", "dlaczego", "opowiedz", "w jaki sposób"],
};

/** Behaviours that are decided by literal cues before anything else. */
const CUE_FIRST_MOVES = [
  COACHING_COACH_MOVE.JUDGEMENT,
  COACHING_COACH_MOVE.ADVICE,
  COACHING_COACH_MOVE.PROBE_PRESSURE,
  COACHING_COACH_MOVE.REASSURANCE,
] as const;

/**
 * Reflections and summaries are declarative, so they are checked after the question branch:
 * "what do you feel?" is an open question, not a reflection.
 */
const CUE_AFTER_QUESTION_MOVES = [
  COACHING_COACH_MOVE.SUMMARIZE,
  COACHING_COACH_MOVE.REFLECT,
] as const;

export type CoachingMoveClassification = {
  move: CoachingCoachMove;
  /** 0..1. Rules that match a literal cue are more trustworthy than punctuation heuristics. */
  confidence: number;
  matchedRule: string;
};

const normalize = (content: string): string => content.toLowerCase().replace(/\s+/g, " ").trim();

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whole-phrase match that works for Cyrillic and Latin scripts. */
const containsPhrase = (haystack: string, phrase: string): boolean => {
  const pattern = new RegExp(`(?<!\\p{L})${escapeRegExp(phrase)}(?!\\p{L})`, "u");

  return pattern.test(haystack);
};

const getLanguagesToCheck = (
  language?: SupportedLanguages,
): Array<keyof typeof MOVE_CUES.judgement> => {
  if (language === "en" || language === "ru" || language === "pl") return [language];

  return ["en", "ru", "pl"];
};

export const classifyCoachMove = (input: {
  content: string;
  language?: SupportedLanguages;
}): CoachingMoveClassification => {
  const text = normalize(input.content);
  const languages = getLanguagesToCheck(input.language);

  if (!text) return { move: COACHING_COACH_MOVE.NEUTRAL, confidence: 0.3, matchedRule: "empty" };

  const findCue = (move: keyof typeof MOVE_CUES) => {
    for (const language of languages) {
      const match = MOVE_CUES[move][language].find((cue) => containsPhrase(text, cue));
      if (match) return `${move}:${language}:${match}`;
    }

    return undefined;
  };

  for (const move of CUE_FIRST_MOVES) {
    const matchedRule = findCue(move);
    if (matchedRule) return { move, confidence: 0.9, matchedRule };
  }

  const isQuestion = text.includes("?") || text.includes("¿");

  if (isQuestion) {
    const openCues = languages.flatMap((language) => OPEN_QUESTION_CUES[language] ?? []);
    const isOpen = openCues.some((cue) => containsPhrase(text, cue));

    return isOpen
      ? { move: COACHING_COACH_MOVE.OPEN_QUESTION, confidence: 0.6, matchedRule: "question:open" }
      : {
          move: COACHING_COACH_MOVE.CLOSED_QUESTION,
          confidence: 0.6,
          matchedRule: "question:closed",
        };
  }

  for (const move of CUE_AFTER_QUESTION_MOVES) {
    const matchedRule = findCue(move);
    if (matchedRule) return { move, confidence: 0.9, matchedRule };
  }

  return { move: COACHING_COACH_MOVE.NEUTRAL, confidence: 0.4, matchedRule: "fallback:neutral" };
};
