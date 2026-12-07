export type MarkerLayer = "official" | "checklist";

export type ObservableStatus = "checklist_in_material" | "only_official" | "missing";

export type FrameworkMarker = {
  id: string;
  layer: MarkerLayer;
  text: string;
  mapsTo: string[];
};

export type FrameworkCompetence = {
  id: string;
  domain: string;
  title: string;
  definition: string | null;
  definitionNote: string | null;
  scopeNote: string | null;
  observableStatus: ObservableStatus;
  presentInMaterial: boolean;
  markers: FrameworkMarker[];
  officialCount: number;
  checklistCount: number;
  instruments: string[];
  gaps: string[];
  source: string;
};

export type FrameworkDomain = {
  id: string;
  title: string;
  role: string | null;
  competences: string[];
};

export type FrameworkInstrument = {
  id: string;
  title: string;
  source_webinar?: number;
};

export type FrameworkConcept = {
  id: string;
  title: string;
  note?: string;
  source_webinar?: number;
};

export type CompetencyFramework = {
  schemaVersion: number;
  framework: {
    id: string | null;
    title: string | null;
    variant: string | null;
    extractedAt: string | null;
    transcriptionNote: string | null;
    sources: { file: string; webinar: number | null; covers: string | null }[];
  };
  stats: {
    competences: number;
    officialMarkers: number;
    checklistMarkers: number;
    withChecklist: number;
    missing: number;
  };
  domains: FrameworkDomain[];
  competences: FrameworkCompetence[];
  instruments: FrameworkInstrument[];
  concepts: FrameworkConcept[];
  ethics: { document: string; note: string } | null;
};

export type CompetenceFilter = "all" | "withChecklist" | "officialOnly" | "missing";
