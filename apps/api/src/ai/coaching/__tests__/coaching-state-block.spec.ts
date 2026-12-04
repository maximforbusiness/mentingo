import { promptTemplates } from "@repo/prompts";
import {
  COACHING_CLIENT_AFFECT,
  COACHING_COACH_MOVE,
  COACHING_DISCLOSURE_GATE,
  type CoachingClientScenario,
} from "@repo/shared";
import Handlebars from "handlebars";

import { buildStateBlockVariables } from "src/ai/coaching/coaching-state-block";
import { createInitialClientState } from "src/ai/coaching/coaching-state-machine";

const scenario: CoachingClientScenario = {
  client: {
    surface: { en: "I am fine.", ru: "У меня всё нормально." },
    processingPolicy: {
      en: "Answers only what is asked.",
      ru: "Отвечает только на то, что спросили.",
    },
    innerMonologue: {
      en: "They will not understand anyway.",
      ru: "Они всё равно не поймут.",
    },
    affectStart: COACHING_CLIENT_AFFECT.GUARDED,
    trustStart: 0,
  },
  facts: [
    {
      id: "surface",
      openAt: COACHING_DISCLOSURE_GATE.OPENING,
      text: { en: "Work is busy.", ru: "На работе много дел." },
    },
    {
      id: "deadline",
      openAt: COACHING_DISCLOSURE_GATE.ASKED_OR_NATURAL,
      text: { en: "The deadline moved twice.", ru: "Срок сдвигали дважды." },
      topics: ["сроки", "deadline"],
    },
    {
      id: "fear",
      openAt: COACHING_DISCLOSURE_GATE.FELT_SAFE,
      text: { en: "I am afraid of being fired.", ru: "Я боюсь, что меня уволят." },
      topics: ["страх", "fear"],
    },
  ],
  disclosurePolicy: {},
  antiGoals: [],
};

describe("coaching state block", () => {
  it("puts only visible facts into the allowed list and localises them", () => {
    const variables = buildStateBlockVariables({
      state: createInitialClientState({}),
      move: COACHING_COACH_MOVE.OPEN_QUESTION,
      scenario,
      language: "ru",
    });

    expect(variables.allowedFacts).toBe("- На работе много дел.");
    expect(variables.allowedFacts).not.toContain("срок");
  });

  it("describes withheld material by topic without leaking its content", () => {
    const variables = buildStateBlockVariables({
      state: createInitialClientState({}),
      move: COACHING_COACH_MOVE.OPEN_QUESTION,
      scenario,
      language: "ru",
    });

    expect(variables.withheldTopics).toContain("- сроки");
    expect(variables.withheldTopics).toContain("- страх");
    expect(variables.withheldTopics).not.toContain("Срок сдвигали дважды");
    expect(variables.withheldTopics).not.toContain("уволят");
  });

  it("deduplicates repeated topics", () => {
    const variables = buildStateBlockVariables({
      state: createInitialClientState({}),
      move: COACHING_COACH_MOVE.OPEN_QUESTION,
      scenario: {
        ...scenario,
        facts: [
          { ...scenario.facts[1], id: "one", topics: ["сроки"] },
          { ...scenario.facts[1], id: "two", topics: ["сроки"] },
        ],
      },
      language: "ru",
    });

    expect(variables.withheldTopics.match(/- сроки/g)).toHaveLength(1);
  });

  it("renders the affect, gate and depth layer of the current state", () => {
    const variables = buildStateBlockVariables({
      state: createInitialClientState({ affectStart: COACHING_CLIENT_AFFECT.UPSET }),
      move: COACHING_COACH_MOVE.NEUTRAL,
      scenario,
      language: "en",
    });

    expect(variables.gate).toBe(COACHING_DISCLOSURE_GATE.OPENING);
    expect(variables.depthLayer).toBe("1");
    expect(variables.affect).toContain("upset");
  });

  it("falls back to English when the learner language is missing", () => {
    const variables = buildStateBlockVariables({
      state: createInitialClientState({}),
      move: COACHING_COACH_MOVE.NEUTRAL,
      scenario,
      language: "pl",
    });

    expect(variables.allowedFacts).toBe("- Work is busy.");
    expect(variables.innerMonologue).toBe("They will not understand anyway.");
  });

  it("tells the character not to invent facts when nothing is visible yet", () => {
    const variables = buildStateBlockVariables({
      state: createInitialClientState({}),
      move: COACHING_COACH_MOVE.NEUTRAL,
      scenario: { ...scenario, facts: [] },
      language: "ru",
    });

    expect(variables.allowedFacts).toContain("Do not add new facts");
    expect(variables.withheldTopics).toBe("- Nothing else is withheld.");
  });

  it("hides a fact guarded against the current move", () => {
    const variables = buildStateBlockVariables({
      state: {
        ...createInitialClientState({}),
        gate: COACHING_DISCLOSURE_GATE.FELT_SAFE,
      },
      move: COACHING_COACH_MOVE.ADVICE,
      scenario: {
        ...scenario,
        facts: [
          scenario.facts[2] && { ...scenario.facts[2], guardOn: [COACHING_COACH_MOVE.ADVICE] },
        ],
      } as CoachingClientScenario,
      language: "ru",
    });

    expect(variables.allowedFacts).toBe(
      "- Nothing beyond what you have already said in this conversation. Do not add new facts.",
    );
  });
});

describe("coaching state block leak guard", () => {
  const render = (variables: ReturnType<typeof buildStateBlockVariables>) =>
    Handlebars.compile(promptTemplates.coachingStateBlock.template)(variables);

  it("never renders the text of a fact that is still withheld", () => {
    const block = render(
      buildStateBlockVariables({
        state: createInitialClientState({}),
        move: COACHING_COACH_MOVE.OPEN_QUESTION,
        scenario,
        language: "ru",
      }),
    );

    expect(block).toContain("На работе много дел.");
    expect(block).not.toContain("Срок сдвигали дважды");
    expect(block).not.toContain("меня уволят");
    expect(block).toContain("сроки");
  });

  it("renders every fact once the deepest gate is open", () => {
    const block = render(
      buildStateBlockVariables({
        state: {
          ...createInitialClientState({}),
          gate: COACHING_DISCLOSURE_GATE.EARNED_DEEP_TRUST,
        },
        move: COACHING_COACH_MOVE.REFLECT,
        scenario,
        language: "ru",
      }),
    );

    expect(block).toContain("На работе много дел.");
    expect(block).toContain("Срок сдвигали дважды");
    expect(block).toContain("меня уволят");
    expect(block).toContain("- Nothing else is withheld.");
  });

  it("keeps the private interpretation and the instructions in the rendered block", () => {
    const block = render(
      buildStateBlockVariables({
        state: createInitialClientState({}),
        move: COACHING_COACH_MOVE.NEUTRAL,
        scenario,
        language: "ru",
      }),
    );

    expect(block).toContain("Они всё равно не поймут.");
    expect(block).toContain("Отвечает только на то, что спросили.");
    expect(block).toContain("Willingness gate: opening");
  });
});
