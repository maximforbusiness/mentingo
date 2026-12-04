import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";

import i18next from "~/utils/mocks/i18next.mock";
import { renderWith } from "~/utils/testUtils";

import { parseCoachingScenarioText } from "../aiMentorConfiguration.coachingScenario";

import { CoachingScenarioField } from "./CoachingScenarioField";

const renderField = (value = "", errorMessage?: string) => {
  let currentValue = value;

  const view = renderWith().render(
    <CoachingScenarioField
      canEditStructure
      value={currentValue}
      errorMessage={errorMessage}
      onChange={(nextValue) => {
        currentValue = nextValue;
        view.rerender(
          <CoachingScenarioField
            canEditStructure
            value={currentValue}
            errorMessage={errorMessage}
            onChange={(updated) => {
              currentValue = updated;
            }}
          />,
        );
      }}
    />,
  );

  return { getValue: () => currentValue };
};

describe("CoachingScenarioField", () => {
  beforeEach(async () => {
    await i18next.changeLanguage("en");
  });

  it("inserts an example scenario that the checklist accepts", async () => {
    const user = userEvent.setup();
    const { getValue } = renderField();

    await user.click(screen.getByRole("button", { name: "Insert example" }));

    const scenario = parseCoachingScenarioText(getValue());

    expect(scenario?.facts).toHaveLength(3);
    expect(scenario?.facts.some((fact) => fact.guardOn?.length)).toBe(true);
    expect(scenario?.facts.some((fact) => fact.openAt === "felt_safe")).toBe(true);
  });

  it("shows the validation error reported by the form", () => {
    renderField("{{ broken", "This is not valid JSON.");

    expect(screen.getByRole("alert")).toHaveTextContent("This is not valid JSON.");
  });

  it("clears the scenario", async () => {
    const user = userEvent.setup();
    const { getValue } = renderField('{"client":{},"facts":[],"antiGoals":[]}');

    await user.click(screen.getByRole("button", { name: "Clear" }));

    expect(getValue()).toBe("");
  });

  it("summarises the facts and the deepest gate", () => {
    renderField(
      JSON.stringify({
        client: {},
        facts: [
          { id: "a", openAt: "opening", text: {} },
          { id: "b", openAt: "felt_safe", text: {} },
        ],
        antiGoals: [],
      }),
    );

    expect(screen.getByText(/2 facts, deepest gate: felt_safe/)).toBeInTheDocument();
  });
});
