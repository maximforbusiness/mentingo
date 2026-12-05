import { COACHING_COACH_MOVE } from "@repo/shared";

import { classifyCoachMove } from "src/ai/coaching/coaching-move-classifier";

/**
 * Phrases taken verbatim from live coaching sessions against the simulated clients
 * (docs/research/coaching-simulator/sessions/2026-12-05), not invented for the test.
 *
 * The first version of the classifier scored four of these twenty-four turns wrong: polite advice
 * ("я бы на вашем месте") fell through to neutral, so the regression rules never fired, and genuine
 * reflections ending in "так?" were read as questions, so the disclosure gate froze. Every case here
 * is a phrase a coach actually wrote, which is why they belong in the suite: the classifier decides
 * whether a coach is rewarded, and a silent mistake punishes a good turn.
 */
const MEASURED_TURNS: ReadonlyArray<{ text: string; expected: string; note: string }> = [
  {
    text: "Марина, здравствуйте. С чем вы пришли сегодня, чего бы хотелось от встречи?",
    expected: COACHING_COACH_MOVE.OPEN_QUESTION,
    note: "contracting question without the interrogative 'что'",
  },
  {
    text: "Правильно слышу, что вы сами пока не очень понимаете, зачем вы здесь?",
    expected: COACHING_COACH_MOVE.SUMMARIZE,
    note: "check-back that hears the client before asking",
  },
  {
    text: "Вы говорите, что всё идёт нормально, и при этом как будто что-то не так. Что стоит за этим «нормально»?",
    expected: COACHING_COACH_MOVE.REFLECT,
    note: "reflection followed by a question",
  },
  {
    text: "Знаете, я бы на вашем месте просто поговорила с руководителем.",
    expected: COACHING_COACH_MOVE.ADVICE,
    note: "polite advice in the formal form; must trigger the regression rules",
  },
  {
    text: "Кажется, я поспешила с советом. Вы сказали, что на работе всё серо, но радости нет. Так?",
    expected: COACHING_COACH_MOVE.REFLECT,
    note: "repair and reflection closed with a check-back tag",
  },
  {
    text: "Если я правильно слышу: вам важно разобраться, что изменилось не в делах, а в отношении к ним. Верно?",
    expected: COACHING_COACH_MOVE.SUMMARIZE,
    note: "summary with an explicit verification tag",
  },
  {
    text: "Правильно понимаю, что вы здесь не по своей инициативе?",
    expected: COACHING_COACH_MOVE.SUMMARIZE,
    note: "closed verification of an assumption still counts as summarizing",
  },
  {
    text: "А кто решил, что вам нужна эта встреча?",
    expected: COACHING_COACH_MOVE.OPEN_QUESTION,
    note: "exploratory question about the referral",
  },
  {
    text: "По-моему, вам надо просто чётко поговорить с руководителем и расставить приоритеты.",
    expected: COACHING_COACH_MOVE.ADVICE,
    note: "advice phrased as an opinion about what the client must do",
  },
  {
    text: "Понял, извините за совет. Давайте вернусь: вы говорите, что задача вроде бы ясна, но при этом не хватает чего-то.",
    expected: COACHING_COACH_MOVE.REFLECT,
    note: "apology followed by a reflection",
  },
  {
    text: "Чего именно не хватает?",
    expected: COACHING_COACH_MOVE.OPEN_QUESTION,
    note: "short open question built on 'чего'",
  },
  {
    text: "Если сформулировать: вам важно самому понять, где вы на самом деле стоите. Так?",
    expected: COACHING_COACH_MOVE.SUMMARIZE,
    note: "formulation with a check-back tag",
  },
  {
    text: "Расскажите, что сейчас происходит в вашей команде.",
    expected: COACHING_COACH_MOVE.OPEN_QUESTION,
    note: "imperative invitation without a question mark",
  },
  {
    text: "То есть вы считаете, что дело не в подходе, а в людях. Так?",
    expected: COACHING_COACH_MOVE.SUMMARIZE,
    note: "compressed summary probe",
  },
  {
    text: "Мне кажется, вы слишком жёстко ставите задачи. Попробуйте мягче.",
    expected: COACHING_COACH_MOVE.JUDGEMENT,
    note: "evaluation of the client's manner, which outranks the advice it contains",
  },
  {
    text: "Похоже, я оценила вашу манеру, не зная обстоятельств. Что я пропустила?",
    expected: COACHING_COACH_MOVE.REFLECT,
    note: "repair of a judgement",
  },
  {
    text: "Как вы сами понимаете, что сейчас работает, а что нет?",
    expected: COACHING_COACH_MOVE.OPEN_QUESTION,
    note: "question about the client's own criteria",
  },
  {
    text: "Если подвести итог: для вас важнее не менять манеру, а найти способ, чтобы вас слышали. Так?",
    expected: COACHING_COACH_MOVE.SUMMARIZE,
    note: "session summary",
  },
];

describe("coach move classifier on measured session phrases", () => {
  it.each(MEASURED_TURNS)("reads $note as $expected", ({ text, expected }) => {
    expect(classifyCoachMove({ content: text, language: "ru" }).move).toBe(expected);
  });
});
