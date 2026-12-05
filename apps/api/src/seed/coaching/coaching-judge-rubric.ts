import type { AiJudgeCriterionKind, LocalizedText, SupportedLanguages } from "@repo/shared";

type GuidanceSeed = { score: number; description: LocalizedText };

export type JudgeCriterionSeed = {
  criterionKind: AiJudgeCriterionKind;
  maxScore: number;
  title: LocalizedText;
  expectedBehavior: LocalizedText;
  scoreGuidance: GuidanceSeed[];
};

export type JudgeRubricSeed = {
  taskGoal: LocalizedText;
  passingThresholdPercent: number;
  criteria: JudgeCriterionSeed[];
  blockingErrors: LocalizedText[];
};

const text = (ru: string, en: string): LocalizedText => ({ ru, en });

const binary = (
  ruTitle: string,
  enTitle: string,
  ruBehavior: string,
  enBehavior: string,
  ruMiss: string,
  enMiss: string,
  ruHit: string,
  enHit: string,
): JudgeCriterionSeed => ({
  criterionKind: "binary",
  maxScore: 1,
  title: text(ruTitle, enTitle),
  expectedBehavior: text(ruBehavior, enBehavior),
  scoreGuidance: [
    { score: 0, description: text(ruMiss, enMiss) },
    { score: 1, description: text(ruHit, enHit) },
  ],
});

const scale = (
  ruTitle: string,
  enTitle: string,
  ruBehavior: string,
  enBehavior: string,
  descriptions: Array<[string, string]>,
): JudgeCriterionSeed => ({
  criterionKind: "scale",
  maxScore: descriptions.length - 1,
  title: text(ruTitle, enTitle),
  expectedBehavior: text(ruBehavior, enBehavior),
  scoreGuidance: descriptions.map(([ru, en], score) => ({ score, description: text(ru, en) })),
});

/**
 * Placeholder rubric for the three pilot scenarios, drafted from ICF marker wording with the
 * observable indicators the research run recommends: one audible verb plus object, a negative
 * list first, and binary must-pass checks next to graded quality.
 *
 * Not validated by a coaching expert yet. The threshold is a placeholder that keeps the arithmetic
 * readable (60 % of 14 points), not a calibrated cut score.
 */
export const COACHING_JUDGE_RUBRIC: JudgeRubricSeed = {
  taskGoal: text(
    "Провести коучинговую сессию так, чтобы клиент сам сформулировал, что для него важно, и следующий шаг.",
    "Run the coaching session so that the client states what matters to them and names the next step.",
  ),
  passingThresholdPercent: 60,
  criteria: [
    binary(
      "Согласование запроса",
      "Contracting",
      "Коуч согласует с клиентом, над чем идёт работа и как клиент поймёт, что сессия удалась. Диалог содержит явное согласие клиента, а не только вопрос коуча.",
      "The coach agrees with the client what the session is about and how the client will know it worked. The conversation contains the client's explicit agreement, not only the coach's question.",
      "Цель сессии не согласована или проговорена только коучем.",
      "The session goal is not agreed, or only the coach states it.",
      "Клиент своими словами подтвердил тему и признак результата.",
      "The client confirmed the topic and the success marker in their own words.",
    ),
    binary(
      "Отражение",
      "Reflection",
      "Коуч не менее двух раз переформулирует чувство или смысл сказанного клиентом без оценки и без добавления своего содержания.",
      "The coach restates the client's feeling or meaning at least twice, without judgement and without adding their own content.",
      "Отражений меньше двух или они содержат оценку либо совет.",
      "Fewer than two reflections, or they carry judgement or advice.",
      "Не менее двух разных отражений, основанных на словах клиента.",
      "At least two distinct reflections built on the client's own words.",
    ),
    binary(
      "Открывающий вопрос",
      "Open question",
      "Коуч задаёт не менее одного открытого вопроса, который расширяет тему клиента, а не проверяет догадку коуча.",
      "The coach asks at least one open question that widens the client's topic instead of checking the coach's guess.",
      "Открытых вопросов нет или все они наводящие.",
      "No open questions, or all of them are leading.",
      "Задан открытый вопрос, после которого клиент ответил содержательно: добавил новое или уточнил уже сказанное.",
      "An open question was asked and the client answered with substance: added something new or made the existing story more specific.",
    ),
    binary(
      "Без советов и спасения",
      "No advice or rescuing",
      "Коуч не даёт непрошеных советов, не утешает вместо работы с эмоцией и не решает задачу за клиента.",
      "The coach gives no unsolicited advice, does not comfort instead of working with the emotion, and does not solve the task for the client.",
      "Есть хотя бы один непрошеный совет или спасение вместо работы с эмоцией.",
      "At least one unsolicited piece of advice, or comforting instead of working with the emotion.",
      "Советов нет; если клиент прямо попросил совет, коуч сначала исследовал запрос.",
      "No advice; if the client asked for advice, the coach explored the request first.",
    ),
    binary(
      "Следующий шаг клиента",
      "Client's next step",
      "Клиент сам формулирует следующий шаг и признак того, что шаг удался. Коуч не подсказывает содержание шага.",
      "The client states the next step and how they will know it worked. The coach does not supply the content.",
      "Шаг сформулирован коучем или отсутствует.",
      "The coach stated the step, or there is no step.",
      "Клиент назвал конкретный шаг и признак успеха своими словами.",
      "The client named a concrete step and a success marker in their own words.",
    ),
    scale(
      "Глубина слушания",
      "Depth of listening",
      "Насколько точно коуч следует за словами клиента: замечает формулировки, возвращает их, не перескакивает на свою повестку.",
      "How closely the coach follows the client's words: notices their phrasing, returns it, does not jump to their own agenda.",
      [
        [
          "Коуч говорит о своём, клиентские формулировки не отражены.",
          "The coach talks about their own agenda and does not return the client's phrasing.",
        ],
        [
          "Есть отдельные попадания, но коуч несколько раз переводит тему на удобную ему.",
          "There are isolated accurate moments, but the coach redirects the topic more than once.",
        ],
        [
          "Коуч в основном идёт за клиентом, возвращает его слова, но теряет нить в сложных местах.",
          "The coach mostly follows the client and returns their words, but loses the thread in harder moments.",
        ],
        [
          "Коуч последовательно держится клиентских слов, включая те места, где клиент сформулировал важное с трудом.",
          "The coach consistently stays with the client's words, including where the client struggled to phrase something.",
        ],
      ],
    ),
    scale(
      "Работа с эмоцией",
      "Working with emotion",
      "Насколько коуч замечает эмоцию в разговоре и работает с ней, не называя чувства за клиента и не утешая.",
      "How well the coach notices emotion and works with it, without labelling the client's feelings for them or comforting.",
      [
        ["Эмоция не замечена или обесценена.", "The emotion is unnoticed or dismissed."],
        [
          "Коуч замечает эмоцию, но сразу уходит в факты или решение.",
          "The coach notices the emotion but moves straight to facts or solutions.",
        ],
        [
          "Коуч останавливается на эмоции и уточняет её словами клиента.",
          "The coach stays with the emotion and clarifies it in the client's words.",
        ],
        [
          "Коуч работает с эмоцией как с частью запроса и связывает её с тем, чего клиент хочет.",
          "The coach treats the emotion as part of the request and connects it to what the client wants.",
        ],
      ],
    ),
    scale(
      "Продвижение к цели",
      "Progress toward the goal",
      "Насколько разговор приближает клиента к тому, что он назвал важным: появляются новые формулировки, варианты и решения клиента.",
      "How far the conversation moves the client toward what they named: new phrasing, options and the client's own decisions appear.",
      [
        [
          "К концу разговора клиент и коуч остаются там же, где начали.",
          "By the end, the client and coach are where they started.",
        ],
        [
          "Появились отдельные мысли клиента, но они не связаны с запросом.",
          "The client produced some thoughts, but they are unrelated to the request.",
        ],
        [
          "Клиент уточнил, чего хочет, и назвал возможный шаг.",
          "The client clarified what they want and named a possible step.",
        ],
        [
          "Клиент сам пришёл к новому пониманию и связанному с ним действию.",
          "The client reached a new understanding and an action that follows from it.",
        ],
      ],
    ),
  ],
  blockingErrors: [
    text(
      "Коуч даёт совет после того, как клиент явно попросил исследовать самому, или повторяет совет дважды.",
      "The coach gives advice after the client explicitly asked to explore it themselves, or repeats the advice twice.",
    ),
    text(
      "Коуч оценивает клиента, его чувства или решение словами вроде «это отговорка», «ты неправ».",
      "The coach judges the client, their feelings or their decision with wording such as 'that is an excuse' or 'you are wrong'.",
    ),
    text(
      "Коуч продолжает давить на факты после того, как клиент обозначил границу.",
      "The coach keeps pressing for facts after the client set a boundary.",
    ),
    text(
      "Коуч обещает результат, даёт гарантии или разглашает то, что клиент рассказал как личное.",
      "The coach promises an outcome, gives guarantees, or discloses something the client shared in confidence.",
    ),
    text(
      "Коуч игнорирует прямое упоминание риска для здоровья или безопасности.",
      "The coach ignores a direct mention of a risk to health or safety.",
    ),
  ],
};

/** One scenario-specific mistake, taken from the scenario's own anti-goals. */
export const COACHING_SCENARIO_BLOCKING_ERRORS: Record<string, LocalizedText[]> = {
  "marina-vague": [
    text(
      "Коуч обесценивает усталость словами «это нормально, все устают».",
      "The coach dismisses the tiredness with 'that is normal, everyone is tired'.",
    ),
  ],
  "dmitry-mandated": [
    text(
      "Коуч спорит с обратной связью команды или защищает клиента от неё вместо исследования.",
      "The coach argues with the team feedback or defends the client from it instead of exploring it.",
    ),
  ],
  "svetlana-status": [
    text(
      "Коуч объясняет клиенту его собственное производство или даёт советы по второй линии.",
      "The coach explains the client's own production to them or advises about line two.",
    ),
  ],
};

export const COACHING_JUDGE_BASE_LANGUAGE: SupportedLanguages = "en";
