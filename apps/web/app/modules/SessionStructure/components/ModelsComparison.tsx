import { useTranslation } from "react-i18next";

import { Card, CardContent, CardHeader, CardTitle } from "~/components/ui/card";

import type { SessionStructure } from "../sessionStructure.types";

type ModelsComparisonProps = {
  models: SessionStructure["models"];
};

export const ModelsComparison = ({ models }: ModelsComparisonProps) => {
  const { t } = useTranslation();

  return (
    <Card className="shadow-none">
      <CardHeader className="pb-2">
        <CardTitle className="h6 text-neutral-950">{models.title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {models.note && <p className="details-md text-neutral-500">{models.note}</p>}

        <div className="grid gap-3 md:grid-cols-3">
          {models.items.map((model) => (
            <div key={model.id} className="flex flex-col gap-2 rounded-md bg-neutral-50 p-3">
              <span className="body-sm font-semibold text-neutral-950">{model.title}</span>
              <span className="details-md text-neutral-500">{model.origin}</span>
              <span className="details-md text-neutral-800">{model.stages}</span>
              <ul className="flex list-disc flex-col gap-1 pl-4">
                {model.notes.map((note) => (
                  <li key={note} className="details-md text-neutral-600">
                    {note}
                  </li>
                ))}
              </ul>
              {model.ref && (
                <a
                  className="details-md text-primary-800 underline"
                  href={model.ref}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t("sessionStructure.models.source")}
                </a>
              )}
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-2">
          <span className="details-md font-semibold text-neutral-950">
            {t("sessionStructure.models.disagreements")}
          </span>
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {models.disagreements.map((disagreement) => (
              <li key={disagreement} className="body-sm text-neutral-700">
                {disagreement}
              </li>
            ))}
          </ul>
        </div>

        {models.evidenceNote && (
          <p className="details-md rounded-md bg-warning-50 p-3 text-warning-800">
            {models.evidenceNote}
          </p>
        )}
      </CardContent>
    </Card>
  );
};
