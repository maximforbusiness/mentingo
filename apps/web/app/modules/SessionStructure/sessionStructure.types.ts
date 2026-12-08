export type ElementSource = "material" | "paraphrase" | "standard" | "derived";

export type SessionElement = {
  text: string;
  source: ElementSource;
  refs: string[];
};

export type SessionStage = {
  id: string;
  order: number;
  title: string;
  purpose: string;
  sourceFile: string;
  tasks: SessionElement[];
  features: SessionElement[];
  questions: SessionElement[];
  pitfalls: SessionElement[];
  competences: string[];
  instruments: string[];
  instrumentIds: string[];
  materialGaps: string[];
  counts: { tasks: number; questions: number; pitfalls: number };
};

export type SessionFrameSection = {
  title: string | null;
  purpose?: string | null;
  sourceFile?: string | null;
  tasks: SessionElement[];
  questions?: SessionElement[];
};

export type SessionPrinciple = {
  id: string;
  title: string;
  text: string;
  source: ElementSource;
  refs: string[];
};

export type GoalCriterion = {
  id: string;
  title: string;
  text: string;
  question: string;
  source: ElementSource;
};

export type SessionModel = {
  id: string;
  title: string;
  origin: string | null;
  stages: string | null;
  mapping: Record<string, string>;
  notes: string[];
  ref: string | null;
};

export type SessionStructure = {
  schemaVersion: number;
  structure: {
    id: string | null;
    title: string;
    variant: string | null;
    extractedAt: string | null;
    stageSlide: { file: string; page: number; note: string } | null;
  };
  frame: {
    opening: SessionFrameSection;
    result: SessionFrameSection;
    agreement: { title: string | null; parts: SessionElement[] };
  };
  principles: SessionPrinciple[];
  goalCriteria: { title: string | null; criteria: GoalCriterion[] };
  models: {
    title: string | null;
    note: string | null;
    evidenceNote: string | null;
    disagreements: string[];
    items: SessionModel[];
  };
  stages: SessionStage[];
  stats: {
    stages: number;
    tasks: number;
    questions: number;
    pitfalls: number;
    material: number;
    paraphrase: number;
    derived: number;
    total: number;
  };
};
