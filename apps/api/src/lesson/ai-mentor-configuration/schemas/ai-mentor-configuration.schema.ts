import {
  AI_MENTOR_ROLEPLAY_DIFFICULTY,
  AI_MENTOR_TEACHING_STYLE,
  AI_MENTOR_TYPE,
  COACHING_CLIENT_AFFECT,
  COACHING_COACH_MOVE,
  COACHING_DISCLOSURE_GATE,
  SUPPORTED_LANGUAGES,
} from "@repo/shared";
import { Type } from "@sinclair/typebox";

import { UUIDSchema } from "src/common";
import { supportedLanguagesSchema } from "src/courses/schemas/course.schema";

import type {
  AiMentorRoleplayDifficulty,
  AiMentorTeachingStyle,
  CoachingClientScenario,
  CoachingDisclosurePolicy,
  SupportedLanguages,
} from "@repo/shared";
import type { UUIDType } from "src/common";

const nonEmptyTextSchema = Type.String({ minLength: 1 });
const optionalTextSchema = Type.Optional(Type.Union([nonEmptyTextSchema, Type.Null()]));

/**
 * Localized text inside the coaching scenario. Declared per supported language so the static type
 * matches `LocalizedText` exactly; a free-form record would reject optional language keys.
 */
const localizedTextRecordSchema = Type.Object(
  {
    [SUPPORTED_LANGUAGES.EN]: Type.Optional(Type.String()),
    [SUPPORTED_LANGUAGES.PL]: Type.Optional(Type.String()),
    [SUPPORTED_LANGUAGES.DE]: Type.Optional(Type.String()),
    [SUPPORTED_LANGUAGES.LT]: Type.Optional(Type.String()),
    [SUPPORTED_LANGUAGES.CS]: Type.Optional(Type.String()),
    [SUPPORTED_LANGUAGES.ES]: Type.Optional(Type.String()),
    [SUPPORTED_LANGUAGES.FR]: Type.Optional(Type.String()),
    [SUPPORTED_LANGUAGES.RU]: Type.Optional(Type.String()),
  },
  { additionalProperties: false },
);

const coachingGateRuleSchema = Type.Object(
  {
    advanceOn: Type.Array(Type.Enum(COACHING_COACH_MOVE)),
    consecutiveTurns: Type.Integer({ minimum: 1, maximum: 5 }),
  },
  { additionalProperties: false },
);

const coachingRegressionSchema = Type.Object(
  {
    on: Type.Array(Type.Enum(COACHING_COACH_MOVE), { minItems: 1 }),
    gateDelta: Type.Integer({ minimum: -4, maximum: 0 }),
    trustDelta: Type.Number({ minimum: -1, maximum: 1 }),
    affect: Type.Optional(Type.Enum(COACHING_CLIENT_AFFECT)),
    isRupture: Type.Optional(Type.Boolean()),
  },
  { additionalProperties: false },
);

const coachingGatesSchema = Type.Object(
  {
    [COACHING_DISCLOSURE_GATE.OPENING]: Type.Optional(coachingGateRuleSchema),
    [COACHING_DISCLOSURE_GATE.ASKED_OR_NATURAL]: Type.Optional(coachingGateRuleSchema),
    [COACHING_DISCLOSURE_GATE.FELT_HEARD]: Type.Optional(coachingGateRuleSchema),
    [COACHING_DISCLOSURE_GATE.FELT_SAFE]: Type.Optional(coachingGateRuleSchema),
    [COACHING_DISCLOSURE_GATE.EARNED_DEEP_TRUST]: Type.Optional(coachingGateRuleSchema),
  },
  { additionalProperties: false },
);

/**
 * Static type comes from `@repo/shared`, so the API contract and the engine cannot drift; the
 * runtime schema still validates the request body.
 */
export const coachingDisclosurePolicySchema = Type.Unsafe<CoachingDisclosurePolicy>(
  Type.Object(
    {
      version: Type.Optional(Type.Integer({ minimum: 1 })),
      startGate: Type.Optional(Type.Enum(COACHING_DISCLOSURE_GATE)),
      gates: Type.Optional(coachingGatesSchema),
      regressions: Type.Optional(Type.Array(coachingRegressionSchema)),
    },
    { additionalProperties: false },
  ),
);

const coachingScenarioFactSchema = Type.Object(
  {
    id: nonEmptyTextSchema,
    openAt: Type.Enum(COACHING_DISCLOSURE_GATE),
    text: localizedTextRecordSchema,
    guardOn: Type.Optional(Type.Array(Type.Enum(COACHING_COACH_MOVE))),
    topics: Type.Optional(Type.Array(Type.String())),
  },
  { additionalProperties: false },
);

export const coachingClientScenarioSchema = Type.Unsafe<CoachingClientScenario>(
  Type.Object(
    {
      client: Type.Object(
        {
          surface: localizedTextRecordSchema,
          processingPolicy: localizedTextRecordSchema,
          innerMonologue: localizedTextRecordSchema,
          affectStart: Type.Enum(COACHING_CLIENT_AFFECT),
          trustStart: Type.Number({ minimum: 0, maximum: 1 }),
        },
        { additionalProperties: false },
      ),
      facts: Type.Array(coachingScenarioFactSchema),
      disclosurePolicy: Type.Optional(coachingDisclosurePolicySchema),
      antiGoals: Type.Array(localizedTextRecordSchema),
    },
    { additionalProperties: false },
  ),
);

const commonContentProperties = {
  openingInstruction: optionalTextSchema,
  additionalInstructions: optionalTextSchema,
};

export const aiMentorTeacherConfigurationContentSchema = Type.Object(
  {
    type: Type.Literal(AI_MENTOR_TYPE.TEACHER),
    taskGoal: nonEmptyTextSchema,
    expertise: nonEmptyTextSchema,
    contentScope: nonEmptyTextSchema,
    teachingStyle: Type.Enum(AI_MENTOR_TEACHING_STYLE),
    feedbackGuidance: optionalTextSchema,
    ...commonContentProperties,
  },
  { additionalProperties: false },
);

export const aiMentorRoleplayConfigurationContentSchema = Type.Object(
  {
    type: Type.Literal(AI_MENTOR_TYPE.ROLEPLAY),
    scenario: nonEmptyTextSchema,
    aiRole: nonEmptyTextSchema,
    learnerRole: nonEmptyTextSchema,
    characterGoal: nonEmptyTextSchema,
    difficulty: Type.Enum(AI_MENTOR_ROLEPLAY_DIFFICULTY),
    factsAndConstraints: optionalTextSchema,
    /** Coaching practice scenario: client state, facts and what opens them. */
    clientScenario: Type.Optional(Type.Union([coachingClientScenarioSchema, Type.Null()])),
    disclosurePolicy: Type.Optional(Type.Union([coachingDisclosurePolicySchema, Type.Null()])),
    ...commonContentProperties,
  },
  { additionalProperties: false },
);

export const aiMentorConfigurationContentSchema = Type.Union([
  aiMentorTeacherConfigurationContentSchema,
  aiMentorRoleplayConfigurationContentSchema,
]);

const responseMetadataProperties = {
  id: UUIDSchema,
  aiMentorLessonId: UUIDSchema,
  needsConfiguration: Type.Boolean(),
  hasMissingTranslations: Type.Boolean(),
  language: supportedLanguagesSchema,
  baseLanguage: supportedLanguagesSchema,
  availableLocales: Type.Array(supportedLanguagesSchema),
};

export const aiMentorTeacherConfigurationResponseSchema = Type.Object(
  {
    ...responseMetadataProperties,
    type: Type.Literal(AI_MENTOR_TYPE.TEACHER),
    taskGoal: Type.String(),
    expertise: Type.String(),
    contentScope: Type.String(),
    teachingStyle: Type.Enum(AI_MENTOR_TEACHING_STYLE),
    feedbackGuidance: Type.Union([Type.String(), Type.Null()]),
    openingInstruction: Type.Union([Type.String(), Type.Null()]),
    additionalInstructions: Type.Union([Type.String(), Type.Null()]),
  },
  { additionalProperties: false },
);

export const aiMentorRoleplayConfigurationResponseSchema = Type.Object(
  {
    ...responseMetadataProperties,
    type: Type.Literal(AI_MENTOR_TYPE.ROLEPLAY),
    scenario: Type.String(),
    aiRole: Type.String(),
    learnerRole: Type.String(),
    characterGoal: Type.String(),
    difficulty: Type.Enum(AI_MENTOR_ROLEPLAY_DIFFICULTY),
    factsAndConstraints: Type.Union([Type.String(), Type.Null()]),
    clientScenario: Type.Union([coachingClientScenarioSchema, Type.Null()]),
    disclosurePolicy: Type.Union([coachingDisclosurePolicySchema, Type.Null()]),
    openingInstruction: Type.Union([Type.String(), Type.Null()]),
    additionalInstructions: Type.Union([Type.String(), Type.Null()]),
  },
  { additionalProperties: false },
);

export const aiMentorConfigurationResponseSchema = Type.Union([
  aiMentorTeacherConfigurationResponseSchema,
  aiMentorRoleplayConfigurationResponseSchema,
]);

const teacherTranslationProperties = {
  taskGoal: Type.Optional(nonEmptyTextSchema),
  expertise: Type.Optional(nonEmptyTextSchema),
  contentScope: Type.Optional(nonEmptyTextSchema),
  feedbackGuidance: optionalTextSchema,
  openingInstruction: optionalTextSchema,
  additionalInstructions: optionalTextSchema,
};

const roleplayTranslationProperties = {
  scenario: Type.Optional(nonEmptyTextSchema),
  aiRole: Type.Optional(nonEmptyTextSchema),
  learnerRole: Type.Optional(nonEmptyTextSchema),
  characterGoal: Type.Optional(nonEmptyTextSchema),
  factsAndConstraints: optionalTextSchema,
  openingInstruction: optionalTextSchema,
  additionalInstructions: optionalTextSchema,
};

export const updateAiMentorTeacherConfigurationTranslationSchema = Type.Object(
  {
    type: Type.Literal(AI_MENTOR_TYPE.TEACHER),
    ...teacherTranslationProperties,
  },
  { additionalProperties: false, minProperties: 2 },
);

export const updateAiMentorRoleplayConfigurationTranslationSchema = Type.Object(
  {
    type: Type.Literal(AI_MENTOR_TYPE.ROLEPLAY),
    ...roleplayTranslationProperties,
  },
  { additionalProperties: false, minProperties: 2 },
);

export const updateAiMentorConfigurationTranslationSchema = Type.Union([
  updateAiMentorTeacherConfigurationTranslationSchema,
  updateAiMentorRoleplayConfigurationTranslationSchema,
]);

type AiMentorCommonConfigurationContent = {
  openingInstruction?: string | null;
  additionalInstructions?: string | null;
};

export type AiMentorTeacherConfigurationContent = AiMentorCommonConfigurationContent & {
  type: typeof AI_MENTOR_TYPE.TEACHER;
  taskGoal: string;
  expertise: string;
  contentScope: string;
  teachingStyle: AiMentorTeachingStyle;
  feedbackGuidance?: string | null;
};

export type AiMentorRoleplayConfigurationContent = AiMentorCommonConfigurationContent & {
  type: typeof AI_MENTOR_TYPE.ROLEPLAY;
  scenario: string;
  aiRole: string;
  learnerRole: string;
  characterGoal: string;
  difficulty: AiMentorRoleplayDifficulty;
  factsAndConstraints?: string | null;
  clientScenario?: CoachingClientScenario | null;
  disclosurePolicy?: CoachingDisclosurePolicy | null;
};

export type AiMentorConfigurationContent =
  | AiMentorTeacherConfigurationContent
  | AiMentorRoleplayConfigurationContent;

type AiMentorConfigurationResponseMetadata = {
  id: UUIDType;
  aiMentorLessonId: UUIDType;
  needsConfiguration: boolean;
  hasMissingTranslations: boolean;
  openingInstruction: string | null;
  additionalInstructions: string | null;
  language: SupportedLanguages;
  baseLanguage: SupportedLanguages;
  availableLocales: SupportedLanguages[];
};

export type AiMentorConfigurationResponse = AiMentorConfigurationResponseMetadata &
  (
    | {
        type: typeof AI_MENTOR_TYPE.TEACHER;
        taskGoal: string;
        expertise: string;
        contentScope: string;
        teachingStyle: AiMentorTeachingStyle;
        feedbackGuidance: string | null;
      }
    | {
        type: typeof AI_MENTOR_TYPE.ROLEPLAY;
        scenario: string;
        aiRole: string;
        learnerRole: string;
        characterGoal: string;
        difficulty: AiMentorRoleplayDifficulty;
        factsAndConstraints: string | null;
        clientScenario: CoachingClientScenario | null;
        disclosurePolicy: CoachingDisclosurePolicy | null;
      }
  );

export type UpdateAiMentorTeacherConfigurationTranslationBody = {
  type: typeof AI_MENTOR_TYPE.TEACHER;
  taskGoal?: string;
  expertise?: string;
  contentScope?: string;
  feedbackGuidance?: string | null;
  openingInstruction?: string | null;
  additionalInstructions?: string | null;
};

export type UpdateAiMentorRoleplayConfigurationTranslationBody = {
  type: typeof AI_MENTOR_TYPE.ROLEPLAY;
  scenario?: string;
  aiRole?: string;
  learnerRole?: string;
  characterGoal?: string;
  factsAndConstraints?: string | null;
  openingInstruction?: string | null;
  additionalInstructions?: string | null;
};

export type UpdateAiMentorConfigurationTranslationBody =
  | UpdateAiMentorTeacherConfigurationTranslationBody
  | UpdateAiMentorRoleplayConfigurationTranslationBody;
