import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import { PageWrapper } from "~/components/PageWrapper";
import { Card, CardContent } from "~/components/ui/card";
import { setPageTitle } from "~/utils/setPageTitle";

import { CompetencyDetail } from "./components/CompetencyDetail";
import { FrameworkList } from "./components/FrameworkList";
import { FrameworkStats } from "./components/FrameworkStats";
import frameworkData from "./framework.generated.json";

import type { CompetenceFilter, CompetencyFramework } from "./framework.types";
import type { MetaFunction } from "@remix-run/react";

export const meta: MetaFunction = ({ matches }) =>
  setPageTitle(matches, "pages.competencyFramework");

const framework = frameworkData as CompetencyFramework;

const normalize = (value: string) => value.toLowerCase().trim();

const matchesFilter = (competence: CompetencyFramework["competences"][number], filter: string) => {
  if (filter === "withChecklist") return competence.checklistCount > 0;
  if (filter === "officialOnly")
    return competence.presentInMaterial && competence.checklistCount === 0;
  if (filter === "missing") return !competence.presentInMaterial;
  return true;
};

export default function CompetencyFrameworkPage() {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<CompetenceFilter>("all");
  const [selectedId, setSelectedId] = useState(framework.competences[0]?.id ?? "");

  const visibleCompetences = useMemo(() => {
    const needle = normalize(query);

    return framework.competences
      .filter((competence) => matchesFilter(competence, filter))
      .filter((competence) => {
        if (needle === "") return true;

        const haystack = [
          competence.id,
          competence.title,
          competence.definition ?? "",
          ...competence.markers.map((marker) => `${marker.id} ${marker.text}`),
        ]
          .join(" ")
          .toLowerCase();

        return haystack.includes(needle);
      })
      .map((competence) => competence.id);
  }, [filter, query]);

  const selected =
    framework.competences.find((competence) => competence.id === selectedId) ??
    framework.competences[0];
  const hasSelected = Boolean(selected);
  const hasInstruments = framework.instruments.length > 0;
  const hasTranscriptionNote = Boolean(framework.framework.transcriptionNote);

  const breadcrumbs = [
    { title: t("navigationSideBar.manage"), href: "/admin/courses" },
    { title: t("competencyFramework.title"), href: "/admin/competency-framework" },
  ];

  return (
    <PageWrapper breadcrumbs={breadcrumbs}>
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <h1 className="h4 text-neutral-950">{t("competencyFramework.title")}</h1>
          <p className="body-base text-neutral-600">
            {framework.framework.variant
              ? t("competencyFramework.subtitle", { variant: framework.framework.variant })
              : t("competencyFramework.subtitleFallback")}
          </p>
          <p className="details-md text-neutral-500">{t("competencyFramework.languageNote")}</p>
        </header>

        <FrameworkStats framework={framework} />

        <Card className="border-neutral-200 bg-neutral-50 shadow-none">
          <CardContent className="flex flex-col gap-2 p-4 md:flex-row md:gap-6">
            <h2 className="details-md shrink-0 font-semibold text-neutral-950">
              {t("competencyFramework.legend.title")}
            </h2>
            <p className="body-sm text-neutral-600">
              <span className="details-md rounded bg-neutral-200 px-1.5 text-neutral-700">
                {t("competencyFramework.layers.official")}
              </span>{" "}
              {t("competencyFramework.legend.official")}
            </p>
            <p className="body-sm text-neutral-600">
              <span className="details-md rounded bg-success-100 px-1.5 text-success-700">
                {t("competencyFramework.layers.checklist")}
              </span>{" "}
              {t("competencyFramework.legend.checklist")}
            </p>
          </CardContent>
        </Card>

        <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
          <Card className="h-fit shadow-none">
            <CardContent className="p-4">
              <FrameworkList
                framework={framework}
                selectedId={selected?.id ?? ""}
                query={query}
                filter={filter}
                onQueryChange={setQuery}
                onFilterChange={setFilter}
                onSelect={setSelectedId}
                visibleCompetences={visibleCompetences}
              />
            </CardContent>
          </Card>

          {hasSelected && selected && <CompetencyDetail competence={selected} />}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {hasInstruments && (
            <Card className="shadow-none">
              <CardContent className="flex flex-col gap-2 p-4">
                <h2 className="h6 text-neutral-950">
                  {t("competencyFramework.instruments.title")}
                </h2>
                <ul className="flex flex-wrap gap-2">
                  {framework.instruments.map((instrument) => (
                    <li
                      key={instrument.id}
                      className="details-md rounded-full bg-neutral-100 px-2 py-0.5 text-neutral-700"
                    >
                      {instrument.title}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          <Card className="shadow-none">
            <CardContent className="flex flex-col gap-2 p-4">
              <h2 className="h6 text-neutral-950">{t("competencyFramework.ethics.title")}</h2>
              <p className="body-sm text-neutral-600">
                {framework.ethics ? framework.ethics.note : t("competencyFramework.ethics.missing")}
              </p>
            </CardContent>
          </Card>
        </div>

        {hasTranscriptionNote && (
          <p className="details-sm text-neutral-400">{framework.framework.transcriptionNote}</p>
        )}
      </div>
    </PageWrapper>
  );
}
