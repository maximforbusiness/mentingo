import { useTranslation } from "react-i18next";

import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";

import { CompetencyStatusBadge } from "./CompetencyStatusBadge";

import type { FrameworkCompetence, FrameworkMarker } from "../framework.types";

type CompetencyDetailProps = {
  competence: FrameworkCompetence;
};

const MarkerRow = ({ marker }: { marker: FrameworkMarker }) => {
  const { t } = useTranslation();
  const hasMapping = marker.mapsTo.length > 0;

  return (
    <li className="flex gap-3 border-b border-neutral-100 py-3 last:border-b-0">
      <span className="details-md shrink-0 rounded bg-neutral-100 px-1.5 py-0.5 text-neutral-600">
        {marker.id}
      </span>
      <div className="flex flex-col gap-1">
        <p className="body-sm text-neutral-950">{marker.text}</p>
        {hasMapping && (
          <p className="details-sm text-neutral-500">
            {t("competencyFramework.marker.mapsTo", { markers: marker.mapsTo.join(", ") })}
          </p>
        )}
      </div>
    </li>
  );
};

export const CompetencyDetail = ({ competence }: CompetencyDetailProps) => {
  const { t } = useTranslation();
  const official = competence.markers.filter((marker) => marker.layer === "official");
  const checklist = competence.markers.filter((marker) => marker.layer === "checklist");
  const hasOfficial = official.length > 0;
  const hasChecklist = checklist.length > 0;
  const hasGaps = competence.gaps.length > 0;
  const hasInstruments = competence.instruments.length > 0;
  const showsGapNotice =
    !competence.presentInMaterial || (competence.presentInMaterial && !hasChecklist);

  return (
    <div className="flex flex-col gap-4" data-testid="competency-framework-detail">
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="details-md rounded bg-neutral-100 px-1.5 text-neutral-600">
            {competence.domain}
          </span>
          <h2 className="h5 text-neutral-950">
            {competence.id}. {competence.title}
          </h2>
          <CompetencyStatusBadge competence={competence} />
        </div>

        {competence.definition ? (
          <p className="body-base text-neutral-700">{competence.definition}</p>
        ) : (
          <p className="body-sm text-neutral-500">
            {t("competencyFramework.detail.definitionMissing")}
          </p>
        )}

        {competence.scopeNote && (
          <p className="details-md text-neutral-500">{competence.scopeNote}</p>
        )}
      </div>

      {showsGapNotice && (
        <Card className="border-warning-200 bg-warning-50 shadow-none">
          <CardContent className="body-sm p-4 text-warning-800">
            {competence.presentInMaterial
              ? t("competencyFramework.detail.noChecklist")
              : t("competencyFramework.detail.notInMaterial")}
          </CardContent>
        </Card>
      )}

      {hasOfficial && (
        <Card className="shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="h6 text-neutral-950">
              {t("competencyFramework.detail.officialMarkers", { count: official.length })}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul>
              {official.map((marker) => (
                <MarkerRow key={marker.id} marker={marker} />
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {hasChecklist && (
        <Card className="shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="h6 text-neutral-950">
              {t("competencyFramework.detail.checklistMarkers", { count: checklist.length })}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul>
              {checklist.map((marker) => (
                <MarkerRow key={marker.id} marker={marker} />
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {hasGaps && (
        <Card className="shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="h6 text-neutral-950">
              {t("competencyFramework.detail.gaps")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex list-disc flex-col gap-1 pl-5">
              {competence.gaps.map((gap) => (
                <li key={gap} className="body-sm text-neutral-700">
                  {gap}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {hasInstruments && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="details-md text-neutral-500">
            {t("competencyFramework.detail.instruments")}
          </span>
          {competence.instruments.map((instrument) => (
            <span
              key={instrument}
              className="details-md rounded-full bg-neutral-100 px-2 py-0.5 text-neutral-700"
            >
              {instrument}
            </span>
          ))}
        </div>
      )}

      <p className="details-sm text-neutral-400">
        {t("competencyFramework.detail.source", { file: competence.source })}
      </p>
    </div>
  );
};
