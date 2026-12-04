import {
  COACHING_CLIENT_AFFECT,
  COACHING_COACH_MOVE,
  COACHING_DISCLOSURE_GATE,
  type CoachingClientScenario,
} from "@repo/shared";

const localized = (language: string, text: string) => ({ [language]: text });

/**
 * The scenario is a nested structure with text per language, while the admin form edits one language
 * at a time. It is therefore authored as JSON text: the form holds the text, the schema validates it,
 * and the mapper turns it into the object the API expects.
 */
export const parseCoachingScenarioText = (
  value: string | null | undefined,
): CoachingClientScenario | null => {
  if (!value || !value.trim()) return null;

  const parsed: unknown = JSON.parse(value);

  if (!parsed || typeof parsed !== "object") throw new Error("shape");
  if (!("client" in parsed) || typeof parsed.client !== "object") throw new Error("shape");
  if (!("facts" in parsed) || !Array.isArray(parsed.facts)) throw new Error("shape");
  if (!("antiGoals" in parsed) || !Array.isArray(parsed.antiGoals)) throw new Error("shape");

  return parsed as CoachingClientScenario;
};

export const formatCoachingScenarioText = (
  scenario: CoachingClientScenario | null | undefined,
): string => (scenario ? JSON.stringify(scenario, null, 2) : "");

/** A smallest viable scenario, so an author starts from something that already passes validation. */
export const buildExampleCoachingScenarioText = (language: string): string =>
  JSON.stringify(buildExampleCoachingScenario(language), null, 2);

const buildExampleCoachingScenario = (language: string): CoachingClientScenario => ({
  client: {
    surface: localized(
      language,
      "Клиент входит в разговор сдержанно и отрицает, что есть проблема.",
    ),
    processingPolicy: localized(
      language,
      "Отвечает коротко на общий вопрос. Оживает, когда её слова возвращают точно и без оценки.",
    ),
    innerMonologue: localized(language, "Всё равно не поймут."),
    affectStart: COACHING_CLIENT_AFFECT.GUARDED,
    trustStart: 0.2,
  },
  facts: [
    {
      id: "surface",
      openAt: COACHING_DISCLOSURE_GATE.OPENING,
      text: localized(language, "На работе всё ровно, но радости нет."),
    },
    {
      id: "asked",
      openAt: COACHING_DISCLOSURE_GATE.ASKED_OR_NATURAL,
      text: localized(language, "Последние месяцы не хочется идти на работу по утрам."),
      topics: ["утро", "работа"],
    },
    {
      id: "deep",
      openAt: COACHING_DISCLOSURE_GATE.FELT_SAFE,
      text: localized(language, "Руководитель сказал, что снимет меня с проекта."),
      guardOn: [COACHING_COACH_MOVE.ADVICE],
      topics: ["руководитель"],
    },
  ],
  disclosurePolicy: {},
  antiGoals: [localized(language, "предложить сменить работу до того, как клиент назвал запрос")],
});
