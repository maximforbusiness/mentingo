import { useTranslation } from "react-i18next";

import { cn } from "~/lib/utils";

import { SourceBadge } from "./SourceBadge";

import type { SessionElement, SessionStage } from "../sessionStructure.types";


type ElementListProps = {
  elements: SessionElement[];
  emptyLabel: string;
  testId?: string;
};

export const ElementList = ({ elements, emptyLabel, testId }: ElementListProps) => {
  if (elements.length === 0) {
    return <p className="body-sm text-neutral-500">{emptyLabel}</p>;
  }

  return (
    <ul className="flex flex-col gap-2" data-testid={testId}>
      {elements.map((element) => (
        <li key={element.text} className="flex gap-2">
          <span className="mt-2 size-1.5 shrink-0 rounded-full bg-neutral-300" />
          <span className="body-sm flex flex-wrap items-center gap-2 text-neutral-800">
            {element.text}
            {element.source !== "material" && <SourceBadge source={element.source} />}
            {element.refs.length > 0 && (
              <span className="details-sm rounded border border-neutral-200 px-1.5 text-neutral-500">
                {element.refs.join(" · ")}
              </span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
};

type StageTimelineProps = {
  stages: SessionStage[];
  openingTitle: string | null;
  resultTitle: string | null;
  selectedId: string;
  onSelect: (id: string) => void;
};

export const StageTimeline = ({
  stages,
  openingTitle,
  resultTitle,
  selectedId,
  onSelect,
}: StageTimelineProps) => {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col gap-2" data-testid="session-stage-timeline">
      <div className="flex flex-wrap items-center gap-2">
        <span className="details-md rounded-full bg-neutral-100 px-3 py-1 text-neutral-600">
          {openingTitle}
        </span>
        <span className="text-neutral-300">→</span>
        {stages.map((stage) => (
          <span key={stage.id} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSelect(stage.id)}
              aria-current={selectedId === stage.id}
              className={cn(
                "details-md rounded-full border px-3 py-1 transition-colors",
                selectedId === stage.id
                  ? "border-primary-500 bg-primary-50 text-primary-800"
                  : "border-neutral-200 text-neutral-700 hover:border-neutral-300",
              )}
            >
              {stage.order}. {stage.title}
            </button>
            <span className="text-neutral-300">→</span>
          </span>
        ))}
        <span className="details-md rounded-full bg-neutral-100 px-3 py-1 text-neutral-600">
          {resultTitle}
        </span>
      </div>
      <p className="details-sm text-neutral-400">{t("sessionStructure.timeline.base")}</p>
    </div>
  );
};
