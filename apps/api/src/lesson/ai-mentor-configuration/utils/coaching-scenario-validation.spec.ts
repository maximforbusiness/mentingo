import {
  COACHING_CLIENT_AFFECT,
  COACHING_DISCLOSURE_GATE,
  type CoachingClientScenario,
} from "@repo/shared";

import { findCoachingScenarioIssue } from "src/lesson/ai-mentor-configuration/utils/coaching-scenario-validation";

const scenario = (overrides: Partial<CoachingClientScenario> = {}): CoachingClientScenario => ({
  client: {
    surface: { ru: "Сдержанно входит в разговор." },
    processingPolicy: { ru: "Отвечает на конкретный вопрос." },
    innerMonologue: { ru: "Всё равно не поймут." },
    affectStart: COACHING_CLIENT_AFFECT.GUARDED,
    trustStart: 0.1,
  },
  facts: [
    {
      id: "surface",
      openAt: COACHING_DISCLOSURE_GATE.OPENING,
      text: { ru: "На работе всё ровно." },
    },
    {
      id: "asked",
      openAt: COACHING_DISCLOSURE_GATE.ASKED_OR_NATURAL,
      text: { ru: "Утром не хочется идти." },
    },
    {
      id: "deep",
      openAt: COACHING_DISCLOSURE_GATE.FELT_SAFE,
      text: { ru: "Руководитель грозит снять с проекта." },
      guardOn: ["advice"],
    },
  ],
  antiGoals: [{ ru: "давать советы" }],
  ...overrides,
});

describe("coaching scenario authoring checklist", () => {
  it("accepts a scenario that follows the checklist", () => {
    expect(findCoachingScenarioIssue(scenario())).toBeNull();
  });

  it("requires the client block to be described", () => {
    expect(
      findCoachingScenarioIssue(
        scenario({
          client: {
            surface: { ru: "" },
            processingPolicy: { ru: "Отвечает." },
            innerMonologue: { ru: "Молчит." },
            affectStart: COACHING_CLIENT_AFFECT.GUARDED,
            trustStart: 0,
          },
        }),
      ),
    ).toBe("aiMentorConfiguration.errors.coaching.clientTextRequired");
  });

  it("requires three to five facts", () => {
    expect(findCoachingScenarioIssue(scenario({ facts: scenario().facts.slice(0, 2) }))).toBe(
      "aiMentorConfiguration.errors.coaching.factCount",
    );
  });

  it("requires a fact that opens only after trust", () => {
    expect(
      findCoachingScenarioIssue(
        scenario({
          facts: scenario().facts.map((fact) => ({
            ...fact,
            openAt: COACHING_DISCLOSURE_GATE.ASKED_OR_NATURAL,
          })),
        }),
      ),
    ).toBe("aiMentorConfiguration.errors.coaching.missingDeepFact");
  });

  it("requires at least one guarded fact", () => {
    expect(
      findCoachingScenarioIssue(
        scenario({ facts: scenario().facts.map(({ guardOn: _guardOn, ...fact }) => fact) }),
      ),
    ).toBe("aiMentorConfiguration.errors.coaching.missingGuardedFact");
  });

  it("rejects duplicate fact identifiers", () => {
    const facts = scenario().facts.map((fact) => ({ ...fact, id: "same" }));

    expect(findCoachingScenarioIssue(scenario({ facts }))).toBe(
      "aiMentorConfiguration.errors.coaching.duplicateFactId",
    );
  });

  it("requires text for every fact", () => {
    const facts = scenario().facts.map((fact, index) =>
      index === 0 ? { ...fact, text: {} } : fact,
    );

    expect(findCoachingScenarioIssue(scenario({ facts }))).toBe(
      "aiMentorConfiguration.errors.coaching.factTextRequired",
    );
  });

  it("rejects an inner monologue that repeats a fact", () => {
    expect(
      findCoachingScenarioIssue(
        scenario({
          client: {
            ...scenario().client,
            innerMonologue: { ru: "Руководитель грозит снять с проекта, вот в чём дело." },
          },
        }),
      ),
    ).toBe("aiMentorConfiguration.errors.coaching.innerMonologueLeak");
  });
});

describe("coaching scenario enum validation", () => {
  it("rejects a fact with a misspelled gate", () => {
    const facts = scenario().facts.map((fact, index) =>
      index === 2 ? { ...fact, openAt: "felt_safee" as never } : fact,
    );

    expect(findCoachingScenarioIssue(scenario({ facts }))).toBe(
      "aiMentorConfiguration.errors.coaching.unknownGate",
    );
  });

  it("rejects an unknown coach move in a guarded fact", () => {
    const facts = scenario().facts.map((fact) =>
      fact.guardOn ? { ...fact, guardOn: ["adviсe" as never] } : fact,
    );

    expect(findCoachingScenarioIssue(scenario({ facts }))).toBe(
      "aiMentorConfiguration.errors.coaching.unknownMove",
    );
  });

  it("rejects an unknown affect", () => {
    const broken = scenario();

    expect(
      findCoachingScenarioIssue({
        ...broken,
        client: { ...broken.client, affectStart: "tired" as never },
      }),
    ).toBe("aiMentorConfiguration.errors.coaching.unknownAffect");
  });

  it("rejects trust outside 0..1", () => {
    const broken = scenario();

    expect(
      findCoachingScenarioIssue({
        ...broken,
        client: { ...broken.client, trustStart: 1.5 },
      }),
    ).toBe("aiMentorConfiguration.errors.coaching.invalidTrust");
  });

  it("rejects an unknown gate inside the disclosure policy", () => {
    expect(
      findCoachingScenarioIssue(
        scenario({
          disclosurePolicy: {
            gates: { nonsense: { advanceOn: ["reflect"], consecutiveTurns: 1 } } as never,
          },
        }),
      ),
    ).toBe("aiMentorConfiguration.errors.coaching.unknownGate");
  });
});
