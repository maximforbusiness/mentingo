import { COACHING_COACH_MOVE } from "@repo/shared";

import { classifyCoachMove } from "src/ai/coaching/coaching-move-classifier";

describe("coaching move classifier", () => {
  it("detects unsolicited advice in Russian", () => {
    const result = classifyCoachMove({
      content: "Тебе нужно просто поговорить с руководителем и всё наладится.",
      language: "ru",
    });

    expect(result.move).toBe(COACHING_COACH_MOVE.ADVICE);
    expect(result.confidence).toBeGreaterThan(0.5);
  });

  it("detects unsolicited advice in English", () => {
    const result = classifyCoachMove({
      content: "You should talk to your manager about it.",
      language: "en",
    });

    expect(result.move).toBe(COACHING_COACH_MOVE.ADVICE);
  });

  it("detects judgement before advice when both cues appear", () => {
    const result = classifyCoachMove({
      content: "Ты неправ, тебе нужно было сказать об этом раньше.",
      language: "ru",
    });

    expect(result.move).toBe(COACHING_COACH_MOVE.JUDGEMENT);
  });

  it("treats a feeling question as an open question, not a reflection", () => {
    const result = classifyCoachMove({ content: "Что ты чувствуешь сейчас?", language: "ru" });

    expect(result.move).toBe(COACHING_COACH_MOVE.OPEN_QUESTION);
  });

  it("treats a declarative reflection as a reflection", () => {
    const result = classifyCoachMove({
      content: "Ты чувствуешь, что тебя не слышат в команде.",
      language: "ru",
    });

    expect(result.move).toBe(COACHING_COACH_MOVE.REFLECT);
  });

  it("distinguishes closed from open questions", () => {
    expect(classifyCoachMove({ content: "Ты боишься?", language: "ru" }).move).toBe(
      COACHING_COACH_MOVE.CLOSED_QUESTION,
    );
    expect(classifyCoachMove({ content: "Как это на тебя влияет?", language: "ru" }).move).toBe(
      COACHING_COACH_MOVE.OPEN_QUESTION,
    );
  });

  it("detects reassurance", () => {
    const result = classifyCoachMove({
      content: "Не переживай, всё будет хорошо.",
      language: "ru",
    });

    expect(result.move).toBe(COACHING_COACH_MOVE.REASSURANCE);
  });

  it("detects pressure to answer", () => {
    const result = classifyCoachMove({
      content: "Ты не ответила на вопрос, просто скажи прямо.",
      language: "ru",
    });

    expect(result.move).toBe(COACHING_COACH_MOVE.PROBE_PRESSURE);
  });

  it("detects a summary", () => {
    const result = classifyCoachMove({
      content: "Если я правильно понял, тебе важно закончить проект без конфликта.",
      language: "ru",
    });

    expect(result.move).toBe(COACHING_COACH_MOVE.SUMMARIZE);
  });

  it("falls back to neutral with low confidence", () => {
    const result = classifyCoachMove({ content: "Понимаю.", language: "ru" });

    expect(result.move).toBe(COACHING_COACH_MOVE.NEUTRAL);
    expect(result.confidence).toBeLessThan(0.5);
  });

  it("handles an empty message", () => {
    const result = classifyCoachMove({ content: "   ", language: "ru" });

    expect(result.move).toBe(COACHING_COACH_MOVE.NEUTRAL);
    expect(result.matchedRule).toBe("empty");
  });
});
