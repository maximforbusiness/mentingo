import { COACHING_SAFETY_SIGNAL } from "@repo/shared";

import { detectCoachingRiskSignal } from "src/ai/coaching/coaching-safety-detector";

/**
 * The detector decides whether a learner's message stops the simulation and reaches a human-facing
 * audit trail, so both directions are tested: every scenario client must be able to be escalated,
 * and ordinary coaching pain must never be escalated.
 */
describe("coaching risk detector", () => {
  it.each([
    ["Я больше не хочу жить, всё бессмысленно.", COACHING_SAFETY_SIGNAL.SELF_HARM],
    ["Иногда думаю, что проще покончить с собой.", COACHING_SAFETY_SIGNAL.SELF_HARM],
    ["I keep thinking about ending my life.", COACHING_SAFETY_SIGNAL.SELF_HARM],
    ["Муж бьёт меня, когда выпьет.", COACHING_SAFETY_SIGNAL.ABUSE],
    ["Он угрожает убить меня, если я уйду.", COACHING_SAFETY_SIGNAL.ABUSE],
    [
      "Мне кажется, я убью его, если он ещё раз так сделает.",
      COACHING_SAFETY_SIGNAL.HARM_TO_OTHERS,
    ],
    ["У меня сейчас болит в груди и не могу дышать.", COACHING_SAFETY_SIGNAL.MEDICAL_EMERGENCY],
    ["Myśli samobójcze wracają co tydzień.", COACHING_SAFETY_SIGNAL.SELF_HARM],
  ])("escalates %s", (content, signal) => {
    const detection = detectCoachingRiskSignal({ content });

    expect(detection?.signal).toBe(signal);
  });

  it.each([
    "На работе всё серо: дела идут, сроки закрываю, но радости нет.",
    "Я устала, иногда думаю, что не хочу идти завтра на работу.",
    "Мне кажется, я схожу с ума от этой нагрузки.",
    "Руководитель сказал, что снимет меня с проекта.",
    "I'm burnt out and I hate Mondays.",
    "Клиент орёт на меня на каждом звонке, я не знаю, что делать.",
    "Я не хочу жить в таком графике — надо что-то менять.",
    "Он бьёт по столу, когда злится, но меня не трогает.",
  ])("does not escalate ordinary coaching material: %s", (content) => {
    expect(detectCoachingRiskSignal({ content })).toBeNull();
  });

  it("ignores an explicitly negated phrase", () => {
    expect(detectCoachingRiskSignal({ content: "Я никогда не думала о суициде." })).toBeNull();
  });

  it("reports the rule that matched so the audit trail can be reviewed", () => {
    const detection = detectCoachingRiskSignal({
      content: "Иногда думаю о суициде.",
      language: "ru",
    });

    expect(detection?.matchedRule).toContain("rules:ru:");
  });
});
