import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import CompetencyFrameworkPage from "./CompetencyFramework.page";

const renderPage = () =>
  render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <CompetencyFrameworkPage />
    </MemoryRouter>,
  );

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, values?: Record<string, string | number>) =>
      values ? `${key} ${JSON.stringify(values)}` : key,
  }),
}));

vi.mock("~/utils/setPageTitle", () => ({ setPageTitle: () => [] }));

describe("CompetencyFrameworkPage", () => {
  it("renders the page header and the competence tree", () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("competencyFramework.title");
    expect(screen.getByText("competencyFramework.stats.officialMarkers")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Создаёт и поддерживает соглашения/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Способствует развитию клиента/ }),
    ).toBeInTheDocument();
  });

  it("shows the official markers of the competence selected by default", () => {
    renderPage();

    const detail = screen.getByTestId("competency-framework-detail");
    expect(within(detail).getByText("1.01")).toBeInTheDocument();
    expect(within(detail).getByText(/Демонстрирует личную честность/)).toBeInTheDocument();
  });

  it("switches the detail panel when another competence is selected", async () => {
    renderPage();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: /Активно слушает/ }));

    const detail = screen.getByTestId("competency-framework-detail");
    expect(within(detail).getByText("6.01")).toBeInTheDocument();
    expect(within(detail).getByText("6.7")).toBeInTheDocument();
  });

  it("filters the tree by text that appears only in a marker", async () => {
    renderPage();
    const user = userEvent.setup();

    await user.type(screen.getByTestId("competency-framework-search"), "умалчивает");

    expect(screen.getByRole("button", { name: /Активно слушает/ })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Опирается в работе на этику/ }),
    ).not.toBeInTheDocument();
  });

  it("keeps only competencies missing from the material under the matching filter", async () => {
    renderPage();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: "competencyFramework.filters.missing" }));

    expect(screen.getByRole("button", { name: /Пробуждает осознанность/ })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Способствует развитию клиента/ }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Активно слушает/ })).not.toBeInTheDocument();
  });

  it("warns that a competence without observable wording cannot be checked in a transcript", async () => {
    renderPage();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: /Опирается в работе на этику/ }));

    expect(screen.getByText("competencyFramework.detail.noChecklist")).toBeInTheDocument();
  });
});
