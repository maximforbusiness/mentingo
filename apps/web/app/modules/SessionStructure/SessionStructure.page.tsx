import { useState } from "react";
import { useTranslation } from "react-i18next";

import { PageWrapper } from "~/components/PageWrapper";
import { Card, CardContent } from "~/components/ui/card";
import { setPageTitle } from "~/utils/setPageTitle";

import { ModelsComparison } from "./components/ModelsComparison";
import { SessionFrame } from "./components/SessionFrame";
import { StageDetail } from "./components/StageDetail";
import { StageTimeline } from "./components/StageTimeline";
import sessionData from "./sessionStructure.generated.json";

import type { SessionStructure } from "./sessionStructure.types";
import type { MetaFunction } from "@remix-run/react";

export const meta: MetaFunction = ({ matches }) => setPageTitle(matches, "pages.sessionStructure");

const structure = sessionData as SessionStructure;

export default function SessionStructurePage() {
  const { t } = useTranslation();
  const [selectedId, setSelectedId] = useState(structure.stages[0]?.id ?? "");

  const selected = structure.stages.find((stage) => stage.id === selectedId) ?? structure.stages[0];

  const breadcrumbs = [
    { title: t("navigationSideBar.manage"), href: "/admin/courses" },
    { title: t("sessionStructure.title"), href: "/admin/session-structure" },
  ];

  return (
    <PageWrapper breadcrumbs={breadcrumbs}>
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <h1 className="h4 text-neutral-950">{t("sessionStructure.title")}</h1>
          {structure.structure.variant && (
            <p className="body-base text-neutral-600">
              {t("sessionStructure.subtitle", { variant: structure.structure.variant })}
            </p>
          )}
          {structure.structure.stageSlide && (
            <p className="details-md text-neutral-500">{structure.structure.stageSlide.note}</p>
          )}
        </header>

        <div className="flex flex-wrap items-center gap-3">
          <span className="details-md rounded-full bg-neutral-100 px-3 py-1 text-neutral-700">
            {t("sessionStructure.stats.stages", { count: structure.stats.stages })}
          </span>
          <span className="details-md rounded-full bg-neutral-100 px-3 py-1 text-neutral-700">
            {t("sessionStructure.stats.questions", { count: structure.stats.questions })}
          </span>
          <span className="details-md rounded-full bg-neutral-100 px-3 py-1 text-neutral-700">
            {t("sessionStructure.stats.tasks", { count: structure.stats.tasks })}
          </span>
          <span className="details-md rounded-full bg-neutral-100 px-3 py-1 text-neutral-700">
            {t("sessionStructure.stats.material", { count: structure.stats.material })}
          </span>
          <span className="details-md rounded-full bg-neutral-100 px-3 py-1 text-neutral-700">
            {t("sessionStructure.stats.paraphrase", { count: structure.stats.paraphrase })}
          </span>
          <span className="details-md rounded-full bg-warning-100 px-3 py-1 text-warning-800">
            {t("sessionStructure.stats.derived", { count: structure.stats.derived })}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4 rounded-md bg-neutral-50 p-3">
          <span className="details-md text-neutral-500">{t("sessionStructure.legend.title")}</span>
          <span className="flex items-center gap-2">
            <span className="size-3 rounded-sm bg-neutral-300" />
            <span className="details-sm text-neutral-600">
              {t("sessionStructure.legend.material")}
            </span>
          </span>
          <span className="flex items-center gap-2">
            <span className="size-3 rounded-sm bg-neutral-100 ring-1 ring-neutral-300" />
            <span className="details-sm text-neutral-600">
              {t("sessionStructure.legend.paraphrase")}
            </span>
          </span>
          <span className="flex items-center gap-2">
            <span className="size-3 rounded-sm bg-warning-200" />
            <span className="details-sm text-neutral-600">
              {t("sessionStructure.legend.derived")}
            </span>
          </span>
        </div>

        <Card className="shadow-none">
          <CardContent className="p-4">
            <StageTimeline
              stages={structure.stages}
              openingTitle={structure.frame.opening.title}
              resultTitle={structure.frame.result.title}
              selectedId={selected?.id ?? ""}
              onSelect={setSelectedId}
            />
          </CardContent>
        </Card>

        {selected && <StageDetail stage={selected} />}

        <SessionFrame
          frame={structure.frame}
          goalCriteria={structure.goalCriteria}
          principles={structure.principles}
        />

        <ModelsComparison models={structure.models} />
      </div>
    </PageWrapper>
  );
}
