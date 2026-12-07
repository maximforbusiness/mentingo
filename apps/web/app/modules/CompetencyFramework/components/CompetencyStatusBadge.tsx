import { useTranslation } from "react-i18next";

import { Badge } from "~/components/ui/badge";
import { cn } from "~/lib/utils";

import type { FrameworkCompetence } from "../framework.types";

type CompetencyStatusBadgeProps = {
  competence: FrameworkCompetence;
  className?: string;
};

export const useCompetencyStatusLabel = () => {
  const { t } = useTranslation();

  return (competence: FrameworkCompetence) => {
    if (!competence.presentInMaterial) return t("competencyFramework.status.missing");
    if (competence.checklistCount > 0) return t("competencyFramework.status.observable");
    return t("competencyFramework.status.officialOnly");
  };
};

export const CompetencyStatusBadge = ({ competence, className }: CompetencyStatusBadgeProps) => {
  const getLabel = useCompetencyStatusLabel();

  const tone = competence.presentInMaterial
    ? competence.checklistCount > 0
      ? "bg-success-100 text-success-700"
      : "bg-warning-100 text-warning-700"
    : "bg-neutral-200 text-neutral-600";

  return <Badge className={cn("whitespace-nowrap", tone, className)}>{getLabel(competence)}</Badge>;
};
