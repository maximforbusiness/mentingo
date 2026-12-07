import { useTranslation } from "react-i18next";

import { Input } from "~/components/ui/input";
import { cn } from "~/lib/utils";

import { CompetencyStatusBadge } from "./CompetencyStatusBadge";

import type { CompetenceFilter, CompetencyFramework } from "../framework.types";

type FrameworkListProps = {
  framework: CompetencyFramework;
  selectedId: string;
  query: string;
  filter: CompetenceFilter;
  onQueryChange: (query: string) => void;
  onFilterChange: (filter: CompetenceFilter) => void;
  onSelect: (id: string) => void;
  visibleCompetences: string[];
};

const FILTERS: CompetenceFilter[] = ["all", "withChecklist", "officialOnly", "missing"];

export const FrameworkList = ({
  framework,
  selectedId,
  query,
  filter,
  onQueryChange,
  onFilterChange,
  onSelect,
  visibleCompetences,
}: FrameworkListProps) => {
  const { t } = useTranslation();

  const filterLabels: Record<CompetenceFilter, string> = {
    all: t("competencyFramework.filters.all"),
    withChecklist: t("competencyFramework.filters.withChecklist"),
    officialOnly: t("competencyFramework.filters.officialOnly"),
    missing: t("competencyFramework.filters.missing"),
  };

  return (
    <div className="flex flex-col gap-4">
      <Input
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        placeholder={t("competencyFramework.searchPlaceholder")}
        data-testid="competency-framework-search"
      />

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => onFilterChange(item)}
            className={cn(
              "details-md rounded-full border px-3 py-1 transition-colors",
              filter === item
                ? "border-primary-500 bg-primary-50 text-primary-800"
                : "border-neutral-200 text-neutral-600 hover:border-neutral-300",
            )}
          >
            {filterLabels[item]}
          </button>
        ))}
      </div>

      {visibleCompetences.length === 0 && (
        <p className="body-sm text-neutral-600">{t("competencyFramework.searchEmpty")}</p>
      )}

      <div className="flex flex-col gap-4">
        {framework.domains.map((domain) => {
          const domainCompetences = framework.competences.filter(
            (competence) =>
              competence.domain === domain.id && visibleCompetences.includes(competence.id),
          );

          if (domainCompetences.length === 0) return null;

          return (
            <section key={domain.id} className="flex flex-col gap-2">
              <header className="flex items-baseline gap-2">
                <span className="details-md rounded bg-neutral-100 px-1.5 text-neutral-600">
                  {domain.id}
                </span>
                <h3 className="body-sm font-semibold text-neutral-950">{domain.title}</h3>
              </header>
              <ul className="flex flex-col gap-1">
                {domainCompetences.map((competence) => (
                  <li key={competence.id}>
                    <button
                      type="button"
                      onClick={() => onSelect(competence.id)}
                      aria-current={selectedId === competence.id}
                      className={cn(
                        "flex w-full flex-col gap-1 rounded-md border px-3 py-2 text-left transition-colors",
                        selectedId === competence.id
                          ? "border-primary-500 bg-primary-50"
                          : "border-transparent hover:border-neutral-200 hover:bg-neutral-50",
                      )}
                    >
                      <span className="flex items-center gap-2">
                        <span className="details-md shrink-0 text-neutral-500">
                          {competence.id}
                        </span>
                        <span className="body-sm font-medium text-neutral-950">
                          {competence.title}
                        </span>
                      </span>
                      <span className="flex flex-wrap items-center gap-1">
                        <CompetencyStatusBadge competence={competence} />
                        <span className="details-sm text-neutral-500">
                          {t("competencyFramework.list.markers", {
                            official: competence.officialCount,
                            checklist: competence.checklistCount,
                          })}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
};
