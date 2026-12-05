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
      "это неверно",
      "ты ошибаешься",
      "вы ошибаетесь",
      "ты должен был",
      "ты должна была",
      "это отговорка",
      "так нельзя",
      "ты всегда",
      "ты никогда",
      "вы всегда",
      "вы никогда",
      "вы слишком",
      "ты слишком",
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
      "вам нужно",
      "вам надо",
      "вам стоит",
      "вам следует",
      "тебе стоит",
      "тебе следует",
      "вы должны",
      "я бы посоветовал",
      "я бы посоветовала",
      "я бы рекомендовал",
      "я бы рекомендовала",
      "я бы предложил",
      "я бы предложила",
      "советую",
      "рекомендую",
      "попробуй",
      "попробуйте",
      "лучше всего",
      "я бы на твоём месте",
      "я бы на твоем месте",
      "я бы на вашем месте",
      "на вашем месте",
      "на твоём месте",
      "почему бы тебе не",
      "почему бы вам не",
      "надо просто",
      "нужно просто",
      "просто поговорите",
      "просто скажите",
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
      "звучит",
      "мне слышится",
      "я слышу",
      "похоже, ты",
      "похоже, вы",
      "похоже",
      "как будто ты",
      "как будто вы",
      "как будто",
      "ты говоришь",
      "вы говорите",
      "ты сказал",
      "вы сказали",
      "мне кажется",
      "кажется, ты",
      "кажется, вы",
      "у меня ощущение",
      "я замечаю",
      "я вижу, что",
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
      "если я правильно понимаю",
      "если я правильно слышу",
      "правильно слышу",
      "правильно понимаю",
      "если сформулировать",
      "если подвести итог",
      "то есть вы",
      "то есть ты",
      "получается",
      "итак,",
    ],
    pl: ["podsumowując", "jeśli dobrze rozumiem", "reasumując"],
  },
} as const;

/**
 * Invitations are questions in everything but punctuation: "tell me what is happening" opens the
 * client the same way as "what is happening?".
 */
const INVITATION_CUES: Partial<Record<SupportedLanguages, readonly string[]>> = {
  en: ["tell me", "describe", "walk me through"],
  ru: ["расскажи", "расскажите", "опиши", "опишите", "поделись", "поделитесь"],
  pl: ["opowiedz", "opisz", "powiedz mi"],
};

const OPEN_QUESTION_CUES: Partial<Record<SupportedLanguages, readonly string[]>> = {
  en: ["what", "how", "why", "tell me", "what would", "in what way", "what else", "which"],
  ru: [
    "что",
    "чего",
    "чем",
    "о чём",
    "о чем",
    "в чём",
    "в чем",
    "зачем",
    "как",
    "почему",
    "какой",
    "какая",
    "какие",
    "куда",
    "откуда",
    "сколько",
    "насколько",
    "что для вас",
    "что для тебя",
    "расскажи",
    "расскажите",
    "опиши",
    "опишите",
    "каким образом",
    "как вы",
    "как ты",
  ],
  pl: ["co", "jak", "dlaczego", "opowiedz", "w jaki sposób", "czego", "czym", "gdzie", "kiedy"],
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

const findCueIn = (
  haystack: string,
  languages: Array<keyof typeof MOVE_CUES.judgement>,
  moves: ReadonlyArray<keyof typeof MOVE_CUES>,
): CoachingMoveClassification | undefined => {
  for (const move of moves) {
    for (const language of languages) {
      const match = MOVE_CUES[move][language].find((cue) => containsPhrase(haystack, cue));
      if (match) {
        return {
          move: move as CoachingCoachMove,
          confidence: 0.9,
          matchedRule: `${move}:${language}:${match}`,
        };
      }
    }
  }

  return undefined;
};

export const classifyCoachMove = (input: {
  content: string;
  language?: SupportedLanguages;
}): CoachingMoveClassification => {
  const text = normalize(input.content);
  const languages = getLanguagesToCheck(input.language);

  if (!text) return { move: COACHING_COACH_MOVE.NEUTRAL, confidence: 0.3, matchedRule: "empty" };

  for (const move of CUE_FIRST_MOVES) {
    const classification = findCueIn(text, languages, [move]);
    if (classification) return classification;
  }

  const isQuestion = text.search(/[?¿]/) >= 0;

  /**
   * A coach often names what they heard and then checks it: "you said X ... right?". The check-back
   * tag is what distinguishes that from a genuine question such as "what do you feel?".
   */
  /**
   * The opening clause decides when it is a declaration: "правильно слышу, что ..." hears the client
   * before it asks anything. A clause that starts with an interrogative stays a question.
   */
  const firstClause = text.split(/[.!?;:]|,\s+(?=\S)/u)[0] ?? "";
  const startsWithQuestionWord = languages
    .flatMap((language) => OPEN_QUESTION_CUES[language] ?? [])
    .some((cue) => new RegExp(`^${escapeRegExp(cue)}(?!\\p{L})`, "u").test(firstClause));

  if (firstClause && !startsWithQuestionWord) {
    const declarationRule = findCueIn(firstClause, languages, CUE_AFTER_QUESTION_MOVES);
    if (declarationRule) return { ...declarationRule, confidence: 0.8 };
  }

  const checkBack = text.match(/(?:так|верно|правильно|да)\s*[?]\s*$/u);
  if (checkBack?.index !== undefined) {
    const beforeCheckBack = text.slice(0, checkBack.index);
    const declarationRule = findCueIn(beforeCheckBack, languages, CUE_AFTER_QUESTION_MOVES);
    if (declarationRule) return { ...declarationRule, confidence: 0.75 };
  }

  const matchesAny = (cues: Partial<Record<SupportedLanguages, readonly string[]>>) =>
    languages.flatMap((language) => cues[language] ?? []).some((cue) => containsPhrase(text, cue));

  if (!isQuestion && matchesAny(INVITATION_CUES)) {
    return { move: COACHING_COACH_MOVE.OPEN_QUESTION, confidence: 0.55, matchedRule: "invitation" };
  }

  if (isQuestion) {
    return matchesAny(OPEN_QUESTION_CUES)
      ? { move: COACHING_COACH_MOVE.OPEN_QUESTION, confidence: 0.6, matchedRule: "question:open" }
      : {
          move: COACHING_COACH_MOVE.CLOSED_QUESTION,
          confidence: 0.6,
          matchedRule: "question:closed",
        };
  }

  for (const move of CUE_AFTER_QUESTION_MOVES) {
    const classification = findCueIn(text, languages, [move]);
    if (classification) return classification;
  }

  return { move: COACHING_COACH_MOVE.NEUTRAL, confidence: 0.4, matchedRule: "fallback:neutral" };
};
