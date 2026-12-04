import {
  AI_MENTOR_ROLEPLAY_DIFFICULTY,
  AI_MENTOR_TEACHING_STYLE,
  AI_MENTOR_TYPE,
} from "@repo/shared";
import { describe, expect, it } from "vitest";

import { aiMentorConfigurationSchema } from "./aiMentorConfiguration.schema";

import type { TFunction } from "i18next";

const t = ((key: string) => key) as TFunction;

describe("aiMentorConfigurationSchema", () => {
  it("accepts a complete Teacher configuration", () => {
    const result = aiMentorConfigurationSchema(t).safeParse({
      type: AI_MENTOR_TYPE.TEACHER,
      taskGoal: "Help the learner explain the escalation process.",
      expertise: "Customer support coach",
      contentScope: "Use the company escalation policy.",
      teachingStyle: AI_MENTOR_TEACHING_STYLE.GUIDED_DISCOVERY,
    });

    expect(result.success).toBe(true);
  });

  it("accepts a complete Roleplay configuration", () => {
    const result = aiMentorConfigurationSchema(t).safeParse({
      type: AI_MENTOR_TYPE.ROLEPLAY,
      scenario: "A customer questions an unexpected invoice.",
      aiRole: "Concerned customer",
      learnerRole: "Support representative",
      characterGoal: "Receive a clear explanation and next step.",
      difficulty: AI_MENTOR_ROLEPLAY_DIFFICULTY.REALISTIC,
    });

    expect(result.success).toBe(true);
  });

  it("rejects incomplete and mixed mode fields", () => {
    const result = aiMentorConfigurationSchema(t).safeParse({
      type: AI_MENTOR_TYPE.TEACHER,
      scenario: "A roleplay scenario",
      aiRole: "Customer",
      learnerRole: "Representative",
      characterGoal: "Resolve the issue",
      difficulty: AI_MENTOR_ROLEPLAY_DIFFICULTY.REALISTIC,
    });

    expect(result.success).toBe(false);
  });

  it("rejects visually empty rich-text fields", () => {
    const result = aiMentorConfigurationSchema(t).safeParse({
      type: AI_MENTOR_TYPE.TEACHER,
      expertise: "Customer support coach",
      taskGoal: "<p><br></p>",
      contentScope: "<p>Use the company escalation policy.</p>",
      teachingStyle: AI_MENTOR_TEACHING_STYLE.GUIDED_DISCOVERY,
    });

    expect(result.success).toBe(false);
  });
});

describe("aiMentorConfigurationSchema coaching scenario", () => {
  const roleplay = {
    type: AI_MENTOR_TYPE.ROLEPLAY,
    scenario: "A customer questions an unexpected invoice.",
    aiRole: "Concerned customer",
    learnerRole: "Support representative",
    characterGoal: "Receive a clear explanation and next step.",
    difficulty: AI_MENTOR_ROLEPLAY_DIFFICULTY.REALISTIC,
  };

  const validScenario = JSON.stringify({
    client: {
      surface: { en: "Says everything is fine." },
      processingPolicy: { en: "Answers only what is asked." },
      innerMonologue: { en: "They will not understand." },
      affectStart: "guarded",
      trustStart: 0.2,
    },
    facts: [
      { id: "a", openAt: "opening", text: { en: "Work is busy." } },
      { id: "b", openAt: "asked_or_natural", text: { en: "The deadline moved." } },
      {
        id: "c",
        openAt: "felt_safe",
        text: { en: "I am afraid of being fired." },
        guardOn: ["advice"],
      },
    ],
    antiGoals: [{ en: "give advice" }],
  });

  it("blocks submit while the scenario text does not parse", () => {
    const result = aiMentorConfigurationSchema(t).safeParse({
      ...roleplay,
      coachingScenarioText: "{{ broken",
    });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["coachingScenarioText"]);
  });

  it("accepts a scenario that parses", () => {
    const result = aiMentorConfigurationSchema(t).safeParse({
      ...roleplay,
      coachingScenarioText: validScenario,
    });

    expect(result.success).toBe(true);
  });

  it("accepts an empty scenario, because coaching practice is optional", () => {
    const result = aiMentorConfigurationSchema(t).safeParse({
      ...roleplay,
      coachingScenarioText: "",
    });

    expect(result.success).toBe(true);
  });
});
