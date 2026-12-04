import {
  COACHING_CLIENT_AFFECT,
  COACHING_COACH_MOVE,
  COACHING_DISCLOSURE_GATE,
  COACHING_DISCLOSURE_GATE_ORDER,
  getCoachingGateRank,
  type CoachingClientScenario,
  type CoachingDisclosureGate,
} from "@repo/shared";
import { useEffect, useState } from "react";
import { useFormContext } from "react-hook-form";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "~/components/ui/form";
import { Textarea } from "~/components/ui/textarea";

type CoachingFormValues = {
  clientScenario?: CoachingClientScenario | null;
};

type CoachingScenarioFieldProps = {
  canEditStructure: boolean;
};

const localized = (language: string, text: string) => ({ [language]: text });

/** A smallest viable scenario, so an author starts from something that already passes validation. */
const buildExampleScenario = (language: string): CoachingClientScenario => ({
  client: {
    surface: localized(
      language,
      "Клиент входит в разговор сдержанно и отрицает, что есть проблема.",
    ),
    processingPolicy: localized(
      language,
      "Отвечает коротко на общий вопрос. Оживает, когда её слова возвращают точно и без оценки.",
    ),
    innerMonologue: localized(language, "Всё равно не поймут."),
    affectStart: COACHING_CLIENT_AFFECT.GUARDED,
    trustStart: 0.2,
  },
  facts: [
    {
      id: "surface",
      openAt: COACHING_DISCLOSURE_GATE.OPENING,
      text: localized(language, "На работе всё ровно, но радости нет."),
    },
    {
      id: "asked",
      openAt: COACHING_DISCLOSURE_GATE.ASKED_OR_NATURAL,
      text: localized(language, "Последние месяцы не хочется идти на работу по утрам."),
      topics: ["утро", "работа"],
    },
    {
      id: "deep",
      openAt: COACHING_DISCLOSURE_GATE.FELT_SAFE,
      text: localized(language, "Руководитель сказал, что снимет меня с проекта."),
      guardOn: [COACHING_COACH_MOVE.ADVICE],
      topics: ["руководитель"],
    },
  ],
  disclosurePolicy: {},
  antiGoals: [localized(language, "предложить сменить работу до того, как клиент назвал запрос")],
});

const parseScenario = (value: string): CoachingClientScenario | null => {
  if (!value.trim()) return null;

  const parsed: unknown = JSON.parse(value);

  if (!parsed || typeof parsed !== "object") throw new Error("shape");
  if (!("client" in parsed) || typeof parsed.client !== "object") throw new Error("shape");
  if (!("facts" in parsed) || !Array.isArray(parsed.facts)) throw new Error("shape");
  if (!("antiGoals" in parsed) || !Array.isArray(parsed.antiGoals)) throw new Error("shape");

  return parsed as CoachingClientScenario;
};

const formatScenario = (value: CoachingClientScenario | null | undefined): string =>
  value ? JSON.stringify(value, null, 2) : "";

const getDeepestGate = (facts: CoachingClientScenario["facts"]): CoachingDisclosureGate =>
  facts.reduce<CoachingDisclosureGate>(
    (deepest, fact) =>
      getCoachingGateRank(fact.openAt) > getCoachingGateRank(deepest) ? fact.openAt : deepest,
    COACHING_DISCLOSURE_GATE_ORDER[0],
  );

/**
 * Authors the coaching scenario as JSON.
 *
 * The scenario is a nested structure with per-language text, which the single-language form model
 * cannot edit field by field. The field keeps the typed text locally, writes only a valid parsed
 * scenario into the form, and blocks submit while the text does not parse.
 */
export const CoachingScenarioField = ({ canEditStructure }: CoachingScenarioFieldProps) => {
  const { t, i18n } = useTranslation();
  const form = useFormContext<CoachingFormValues>();

  return (
    <FormField
      control={form.control}
      name="clientScenario"
      render={({ field, fieldState }) => {
        const scenario = field.value ?? null;

        return (
          <CoachingScenarioEditor
            canEditStructure={canEditStructure}
            scenario={scenario}
            errorMessage={fieldState.error?.message}
            language={i18n.language}
            onChange={(nextScenario) => {
              form.setValue("clientScenario", nextScenario, { shouldDirty: true });
              form.clearErrors("clientScenario");
            }}
            onInvalid={(messageKey) => {
              form.setError("clientScenario", { type: "manual", message: t(messageKey) });
            }}
            labels={{
              label: t(
                "adminCourseView.curriculum.lesson.aiMentorConfiguration.coachingScenario.label",
              ),
              optional: t("adminCourseView.curriculum.lesson.aiMentorConfiguration.optional"),
              description: t(
                "adminCourseView.curriculum.lesson.aiMentorConfiguration.coachingScenario.description",
              ),
              placeholder: t(
                "adminCourseView.curriculum.lesson.aiMentorConfiguration.coachingScenario.placeholder",
              ),
              insertExample: t(
                "adminCourseView.curriculum.lesson.aiMentorConfiguration.coachingScenario.insertExample",
              ),
              clear: t(
                "adminCourseView.curriculum.lesson.aiMentorConfiguration.coachingScenario.clear",
              ),
              factsSummary: (count, gate) =>
                t(
                  "adminCourseView.curriculum.lesson.aiMentorConfiguration.coachingScenario.factsSummary",
                  { count, gate },
                ),
              invalidJson: t(
                "adminCourseView.curriculum.lesson.aiMentorConfiguration.coachingScenario.invalidJson",
              ),
              invalidShape: t(
                "adminCourseView.curriculum.lesson.aiMentorConfiguration.coachingScenario.invalidShape",
              ),
            }}
          />
        );
      }}
    />
  );
};

type CoachingScenarioEditorProps = {
  canEditStructure: boolean;
  scenario: CoachingClientScenario | null;
  errorMessage?: string;
  language: string;
  onChange: (scenario: CoachingClientScenario | null) => void;
  onInvalid: (messageKey: string) => void;
  labels: {
    label: string;
    optional: string;
    description: string;
    placeholder: string;
    insertExample: string;
    clear: string;
    factsSummary: (count: number, gate: string) => string;
    invalidJson: string;
    invalidShape: string;
  };
};

const CoachingScenarioEditor = ({
  canEditStructure,
  scenario,
  errorMessage,
  language,
  onChange,
  onInvalid,
  labels,
}: CoachingScenarioEditorProps) => {
  const [text, setText] = useState(() => formatScenario(scenario));

  // Adopt values that arrive from outside (dialog opened later, another language loaded).
  useEffect(() => {
    const formatted = formatScenario(scenario);
    if (formatted === text) return;

    try {
      const parsed = parseScenario(text);
      if (JSON.stringify(parsed) === JSON.stringify(scenario)) return;
    } catch {
      // keep the broken text so the author sees what they typed
      return;
    }

    setText(formatted);
  }, [scenario, text]);

  const applyText = (nextText: string) => {
    setText(nextText);

    try {
      onChange(parseScenario(nextText));
    } catch (error) {
      onInvalid(error instanceof SyntaxError ? labels.invalidJson : labels.invalidShape);
    }
  };

  const facts = scenario?.facts ?? [];

  return (
    <FormItem data-testid="coaching-scenario-field">
      <FormLabel>
        {labels.label}
        <span className="ml-1 font-normal text-neutral-500">{labels.optional}</span>
      </FormLabel>
      <FormDescription>{labels.description}</FormDescription>
      <FormControl>
        <Textarea
          value={text}
          onChange={(event) => applyText(event.target.value)}
          disabled={!canEditStructure}
          rows={14}
          spellCheck={false}
          className="font-mono text-xs"
          placeholder={labels.placeholder}
          aria-label={labels.label}
        />
      </FormControl>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!canEditStructure}
          onClick={() => applyText(JSON.stringify(buildExampleScenario(language), null, 2))}
        >
          {labels.insertExample}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={!canEditStructure}
          onClick={() => applyText("")}
        >
          {labels.clear}
        </Button>
        {facts.length > 0 && (
          <span className="text-xs text-neutral-500">
            {labels.factsSummary(facts.length, getDeepestGate(facts))}
          </span>
        )}
      </div>
      <FormMessage>{errorMessage}</FormMessage>
    </FormItem>
  );
};
