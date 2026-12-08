import { useTranslation } from "react-i18next";

import { cn } from "~/lib/utils";

import type { ElementSource } from "../sessionStructure.types";

type SourceBadgeProps = {
  source: ElementSource;
  className?: string;
};

const TONE: Record<ElementSource, string> = {
  material: "bg-neutral-100 text-neutral-700",
  paraphrase: "bg-neutral-100 text-neutral-600",
  standard: "bg-primary-50 text-primary-800",
  derived: "bg-warning-100 text-warning-800",
};

export const useSourceLabel = () => {
  const { t } = useTranslation();

  return (source: ElementSource) =>
    ({
      material: t("sessionStructure.source.material"),
      paraphrase: t("sessionStructure.source.paraphrase"),
      standard: t("sessionStructure.source.standard"),
      derived: t("sessionStructure.source.derived"),
    })[source];
};

export const SourceBadge = ({ source, className }: SourceBadgeProps) => {
  const getLabel = useSourceLabel();

  return (
    <span className={cn("details-sm rounded px-1.5 py-0.5", TONE[source], className)}>
      {getLabel(source)}
    </span>
  );
};
