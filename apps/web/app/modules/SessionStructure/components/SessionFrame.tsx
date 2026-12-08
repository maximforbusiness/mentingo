import { useTranslation } from "react-i18next";

import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";

import { ElementList } from "./StageTimeline";

import type { SessionStructure } from "../sessionStructure.types";

type SessionFrameProps = {
  frame: SessionStructure["frame"];
  goalCriteria: SessionStructure["goalCriteria"];
  principles: SessionStructure["principles"];
};

export const SessionFrame = ({ frame, goalCriteria, principles }: SessionFrameProps) => {
  const { t } = useTranslation();

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="h6 text-neutral-950">{frame.agreement.title}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {frame.agreement.parts.map((part, index) => (
            <div key={part.text} className="flex gap-3">
              <span className="details-md shrink-0 rounded-full bg-neutral-100 px-2 py-0.5 text-neutral-600">
                {index + 1}
              </span>
              <p className="body-sm text-neutral-700">{part.text}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="h6 text-neutral-950">{frame.opening.title}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p className="body-sm text-neutral-600">{frame.opening.purpose}</p>
          <ElementList
            elements={frame.opening.tasks}
            emptyLabel={t("sessionStructure.empty")}
            testId="session-frame-opening-tasks"
          />
          <ElementList
            elements={frame.opening.questions ?? []}
            emptyLabel={t("sessionStructure.empty")}
            testId="session-frame-opening-questions"
          />
        </CardContent>
      </Card>

      <Card className="shadow-none lg:col-span-2">
        <CardHeader className="pb-2">
          <CardTitle className="h6 text-neutral-950">{goalCriteria.title}</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {goalCriteria.criteria.map((criterion) => (
              <li key={criterion.id} className="flex flex-col gap-1 rounded-md bg-neutral-50 p-3">
                <span className="body-sm font-semibold text-neutral-950">{criterion.title}</span>
                <span className="details-md text-neutral-600">{criterion.text}</span>
                <span className="details-md text-primary-800">«{criterion.question}»</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <Card className="shadow-none lg:col-span-2">
        <CardHeader className="pb-2">
          <CardTitle className="h6 text-neutral-950">
            {t("sessionStructure.principles.title")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {principles.map((principle) => (
              <li key={principle.id} className="flex flex-col gap-1 rounded-md bg-neutral-50 p-3">
                <span className="body-sm font-semibold text-neutral-950">{principle.title}</span>
                <span className="details-md text-neutral-600">{principle.text}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
};
