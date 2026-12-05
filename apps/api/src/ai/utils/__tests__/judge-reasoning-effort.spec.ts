import { resolveAiJudgeReasoningEffort } from "src/ai/ai.constants";

describe("judge reasoning effort", () => {
  it("accepts the vendor values", () => {
    expect(resolveAiJudgeReasoningEffort("low")).toBe("low");
    expect(resolveAiJudgeReasoningEffort("high")).toBe("high");
    expect(resolveAiJudgeReasoningEffort(" medium ")).toBe("medium");
  });

  it("falls back to medium instead of passing an unknown string to the provider", () => {
    expect(resolveAiJudgeReasoningEffort(undefined)).toBe("medium");
    expect(resolveAiJudgeReasoningEffort("")).toBe("medium");
    expect(resolveAiJudgeReasoningEffort("Low")).toBe("medium");
    expect(resolveAiJudgeReasoningEffort("hi")).toBe("medium");
  });
});
