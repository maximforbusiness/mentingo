import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import SessionStructurePage from "./SessionStructure.page";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, values?: Record<string, string | number>) =>
      values ? `${key} ${JSON.stringify(values)}` : key,
  }),
}));

vi.mock("~/utils/setPageTitle", () => ({ setPageTitle: () => [] }));

const renderPage = () =>
  render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <SessionStructurePage />
    </MemoryRouter>,
  );

describe("SessionStructurePage", () => {
  it("shows the five stages of the session timeline", () => {
    renderPage();

    const timeline = screen.getByTestId("session-stage-timeline");
    for (const title of [
      "Целеполагание",
      "Поиск решений",
      "Выбор",
      "Внедрение в жизнь",
      "Завершение",
    ]) {
      expect(within(timeline).getByRole("button", { name: new RegExp(title) })).toBeInTheDocument();
    }
  });

  it("opens on the first stage with its tasks and questions", () => {
    renderPage();

    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Целеполагание");
    const tasks = screen.getByTestId("session-stage-tasks");
    const questions = screen.getByTestId("session-stage-questions");

    expect(within(tasks).getByText(/цель сессии от долгосрочной цели/)).toBeInTheDocument();
    expect(within(questions).getByText(/Что тебя обрадует в конце сессии/)).toBeInTheDocument();
  });

  it("switches to another stage and shows its own questions", async () => {
    renderPage();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: /Поиск решений/ }));

    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Поиск решений");
    const questions = screen.getByTestId("session-stage-questions");
    // «А что ещё» встречается и как вопрос, и в названии инструмента в чипе ссылки
    expect(within(questions).getAllByText(/А что ещё/).length).toBeGreaterThan(0);
    expect(
      within(questions).queryByText(/Что тебя обрадует в конце сессии/),
    ).not.toBeInTheDocument();
  });

  it("marks our own wording apart from the course material", async () => {
    renderPage();
    const user = userEvent.setup();

    await user.click(screen.getByRole("button", { name: /Выбор/ }));

    const questions = screen.getByTestId("session-stage-questions");
    expect(
      within(questions).getAllByText("sessionStructure.source.derived").length,
    ).toBeGreaterThan(0);
  });

  it("does not badge a question quoted from the course and badges a restatement", () => {
    renderPage();

    const questions = screen.getByTestId("session-stage-questions");
    const quoted = within(questions).getByText("Что тебя обрадует в конце сессии?");
    expect(
      within(quoted).queryByText("sessionStructure.source.paraphrase"),
    ).not.toBeInTheDocument();

    const restated = within(questions).getByText(
      /Представь, что цель уже достигнута: что ты видишь, слышишь, чувствуешь/,
    );
    expect(within(restated).getByText("sessionStructure.source.paraphrase")).toBeInTheDocument();
  });

  it("keeps the coaching agreement and the goal criteria on the page", () => {
    renderPage();

    expect(screen.getByText(/Коучинговое соглашение состоит из трёх частей/)).toBeInTheDocument();
    expect(screen.getByText("Позитивная")).toBeInTheDocument();
    expect(screen.getByText("Измеримая")).toBeInTheDocument();
  });

  it("compares the course structure with the published models and says what is not proven", () => {
    renderPage();

    expect(screen.getByText("GROW")).toBeInTheDocument();
    expect(screen.getByText("CLEAR")).toBeInTheDocument();
    expect(screen.getByText("OSKAR")).toBeInTheDocument();
    expect(
      screen.getByText(/Прямых исследований о том, что одна из этих структур/),
    ).toBeInTheDocument();
  });
});
