import { useTranslation } from "react-i18next";

import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";

import { ElementList } from "./StageTimeline";

import type { SessionStage } from "../sessionStructure.types";

type StageDetailProps = {
  stage: SessionStage;
};

export const StageDetail = ({ stage }: StageDetailProps) => {
  const { t } = useTranslation();
  const hasCompetences = stage.competences.length > 0;
  const hasInstruments = stage.instruments.length > 0;
  const hasGaps = stage.materialGaps.length > 0;

  return (
    <div className="flex flex-col gap-4" data-testid="session-stage-detail">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="details-md rounded bg-neutral-100 px-1.5 text-neutral-600">
            {stage.order}
          </span>
          <h2 className="h5 text-neutral-950">{stage.title}</h2>
        </div>
        <p className="body-base text-neutral-700">{stage.purpose}</p>
        <p className="details-sm text-neutral-400">
          {t("sessionStructure.stage.sourceFile", { file: stage.sourceFile })}
        </p>
      </div>

      <Card className="shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="h6 text-neutral-950">{t("sessionStructure.stage.tasks")}</CardTitle>
        </CardHeader>
        <CardContent>
          <ElementList
            elements={stage.tasks}
            emptyLabel={t("sessionStructure.empty")}
            testId="session-stage-tasks"
          />
        </CardContent>
      </Card>

      <Card className="shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="h6 text-neutral-950">
            {t("sessionStructure.stage.features")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ElementList elements={stage.features} emptyLabel={t("sessionStructure.empty")} />
        </CardContent>
      </Card>

      <Card className="shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="h6 text-neutral-950">
            {t("sessionStructure.stage.questions", { count: stage.questions.length })}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ElementList
            elements={stage.questions}
            emptyLabel={t("sessionStructure.empty")}
            testId="session-stage-questions"
          />
        </CardContent>
      </Card>

      <Card className="shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="h6 text-neutral-950">
            {t("sessionStructure.stage.pitfalls")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ElementList
            elements={stage.pitfalls}
            emptyLabel={t("sessionStructure.empty")}
            testId="session-stage-pitfalls"
          />
        </CardContent>
      </Card>

      {hasGaps && (
        <Card className="border-warning-200 bg-warning-50 shadow-none">
          <CardContent className="flex flex-col gap-1 p-4">
            <span className="details-md font-semibold text-warning-800">
              {t("sessionStructure.stage.gaps")}
            </span>
            {stage.materialGaps.map((gap) => (
              <span key={gap} className="body-sm text-warning-800">
                {gap}
              </span>
            ))}
          </CardContent>
        </Card>
      )}

      {hasCompetences && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="details-md text-neutral-500">
            {t("sessionStructure.stage.competences")}
          </span>
          {stage.competences.map((competence) => (
            <span
              key={competence}
              className="details-md rounded bg-neutral-100 px-1.5 py-0.5 text-neutral-700"
            >
              {competence}
            </span>
          ))}
        </div>
      )}

      {hasInstruments && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="details-md text-neutral-500">
            {t("sessionStructure.stage.instruments")}
          </span>
          {stage.instruments.map((instrument) => (
            <span
              key={instrument}
              className="details-md rounded bg-neutral-100 px-1.5 py-0.5 text-neutral-700"
            >
              {instrument}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};
