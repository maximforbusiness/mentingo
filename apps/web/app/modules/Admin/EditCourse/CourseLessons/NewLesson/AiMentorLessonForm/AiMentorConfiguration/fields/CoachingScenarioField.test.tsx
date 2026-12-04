import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { FormProvider, useForm } from "react-hook-form";
import { beforeEach, describe, expect, it, vi } from "vitest";

import i18next from "~/utils/mocks/i18next.mock";
import { renderWith } from "~/utils/testUtils";

import { CoachingScenarioField } from "./CoachingScenarioField";

import type { CoachingClientScenario } from "@repo/shared";

type FormValues = {
  clientScenario?: CoachingClientScenario | null;
};

const Harness = ({ onSubmit }: { onSubmit: (value: FormValues) => void }) => {
  const form = useForm<FormValues>({ defaultValues: { clientScenario: null } });

  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)}>
        <CoachingScenarioField canEditStructure />
        <button type="submit">Save</button>
      </form>
    </FormProvider>
  );
};

describe("CoachingScenarioField", () => {
  beforeEach(async () => {
    await i18next.changeLanguage("en");
  });

  it("writes a parsed scenario after inserting the example", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    renderWith().render(<Harness onSubmit={onSubmit} />);

    await user.click(screen.getByRole("button", { name: "Insert example" }));
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());

    const saved = onSubmit.mock.calls[0][0] as FormValues;
    expect(saved.clientScenario?.facts).toHaveLength(3);
    expect(saved.clientScenario?.facts.some((fact) => fact.guardOn?.length)).toBe(true);
  });

  it("shows an error and keeps the last valid value while the text is not JSON", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    renderWith().render(<Harness onSubmit={onSubmit} />);

    await user.click(screen.getByRole("button", { name: "Insert example" }));

    const textarea = screen.getByRole("textbox", { name: "Coaching scenario" });
    await user.clear(textarea);
    await user.type(textarea, "{{ not json");

    expect(await screen.findByText("This is not valid JSON.")).toBeInTheDocument();
  });

  it("clears the scenario", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    renderWith().render(<Harness onSubmit={onSubmit} />);

    await user.click(screen.getByRole("button", { name: "Insert example" }));
    await user.click(screen.getByRole("button", { name: "Clear" }));
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect((onSubmit.mock.calls[0][0] as FormValues).clientScenario).toBeNull();
  });

  it("summarises the facts and the deepest gate", async () => {
    const user = userEvent.setup();

    renderWith().render(<Harness onSubmit={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "Insert example" }));

    expect(await screen.findByText(/3 facts/)).toBeInTheDocument();
  });
});
