import { useTranslation } from "react-i18next";

import { Card, CardContent } from "~/components/ui/card";

import type { CompetencyFramework } from "../framework.types";

type FrameworkStatsProps = {
  framework: CompetencyFramework;
};

export const FrameworkStats = ({ framework }: FrameworkStatsProps) => {
  const { t } = useTranslation();

  const items: { key: string; label: string; value: number; tone?: string }[] = [
    {
      key: "competences",
      label: t("competencyFramework.stats.competences"),
      value: framework.stats.competences,
    },
    {
      key: "officialMarkers",
      label: t("competencyFramework.stats.officialMarkers"),
      value: framework.stats.officialMarkers,
    },
    {
      key: "checklistMarkers",
      label: t("competencyFramework.stats.checklistMarkers"),
      value: framework.stats.checklistMarkers,
    },
    {
      key: "withChecklist",
      label: t("competencyFramework.stats.withChecklist"),
      value: framework.stats.withChecklist,
      tone: "text-success-700",
    },
    {
      key: "missing",
      label: t("competencyFramework.stats.missing"),
      value: framework.stats.missing,
      tone: framework.stats.missing > 0 ? "text-warning-700" : undefined,
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {items.map((item) => (
        <Card key={item.key} className="border-neutral-200 shadow-none">
          <CardContent className="flex flex-col gap-1 p-4">
            <span className={`h4 leading-none ${item.tone ?? "text-neutral-950"}`}>
              {item.value}
            </span>
            <span className="details-sm text-neutral-600">{item.label}</span>
          </CardContent>
        </Card>
      ))}
    </div>
  );
};
