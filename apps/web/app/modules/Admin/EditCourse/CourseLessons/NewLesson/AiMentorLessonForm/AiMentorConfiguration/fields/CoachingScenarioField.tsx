import {
  COACHING_DISCLOSURE_GATE_ORDER,
  getCoachingGateRank,
  type CoachingClientScenario,
  type CoachingDisclosureGate,
} from "@repo/shared";
import { useTranslation } from "react-i18next";

import { Button } from "~/components/ui/button";
import { Label } from "~/components/ui/label";
import { Textarea } from "~/components/ui/textarea";

import {
  buildExampleCoachingScenarioText,
  parseCoachingScenarioText,
} from "../aiMentorConfiguration.coachingScenario";

type CoachingScenarioFieldProps = {
  canEditStructure: boolean;
  value: string | undefined;
  errorMessage?: string;
  onChange: (value: string) => void;
};

const getDeepestGate = (scenario: CoachingClientScenario): CoachingDisclosureGate =>
  scenario.facts.reduce<CoachingDisclosureGate>(
    (deepest, fact) =>
      getCoachingGateRank(fact.openAt) > getCoachingGateRank(deepest) ? fact.openAt : deepest,
    COACHING_DISCLOSURE_GATE_ORDER[0],
  );

const readScenario = (value: string | undefined): CoachingClientScenario | null => {
  try {
    return parseCoachingScenarioText(value);
  } catch {
    return null;
  }
};

/**
 * Edits the coaching scenario as JSON text.
 *
 * The form holds the text, the form schema parses it, and the mapper turns it into the API object on
 * save, so text that does not parse blocks submit instead of silently saving the previous value.
 */
export const CoachingScenarioField = ({
  canEditStructure,
  value,
  errorMessage,
  onChange,
}: CoachingScenarioFieldProps) => {
  const { t, i18n } = useTranslation();
  const scenario = readScenario(value);

  const label = t("adminCourseView.curriculum.lesson.aiMentorConfiguration.coachingScenario.label");

  return (
    <div className="space-y-2" data-testid="coaching-scenario-field">
      <Label htmlFor="coaching-scenario-text">
        {label}
        <span className="ml-1 font-normal text-neutral-500">
          {t("adminCourseView.curriculum.lesson.aiMentorConfiguration.optional")}
        </span>
      </Label>
      <p className="text-sm text-neutral-500">
        {t("adminCourseView.curriculum.lesson.aiMentorConfiguration.coachingScenario.description")}
      </p>
      <Textarea
        id="coaching-scenario-text"
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value)}
        disabled={!canEditStructure}
        rows={14}
        spellCheck={false}
        className="font-mono text-xs"
        placeholder={t(
          "adminCourseView.curriculum.lesson.aiMentorConfiguration.coachingScenario.placeholder",
        )}
        aria-label={label}
        aria-invalid={Boolean(errorMessage)}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!canEditStructure}
          onClick={() => onChange(buildExampleCoachingScenarioText(i18n.language))}
        >
          {t(
            "adminCourseView.curriculum.lesson.aiMentorConfiguration.coachingScenario.insertExample",
          )}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={!canEditStructure}
          onClick={() => onChange("")}
        >
          {t("adminCourseView.curriculum.lesson.aiMentorConfiguration.coachingScenario.clear")}
        </Button>
        {scenario && scenario.facts.length > 0 && (
          <span className="text-xs text-neutral-500">
            {t(
              "adminCourseView.curriculum.lesson.aiMentorConfiguration.coachingScenario.factsSummary",
              { count: scenario.facts.length, gate: getDeepestGate(scenario) },
            )}
          </span>
        )}
      </div>
      {errorMessage && (
        <p className="text-sm font-medium text-error-500" role="alert">
          {errorMessage}
        </p>
      )}
    </div>
  );
};

export const COACHING_SCENARIO_FIELD_NAME = "coachingScenarioText";
