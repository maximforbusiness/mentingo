import type {
  GetAiMentorConfigurationResponse,
  ReplaceAiMentorConfigurationBody,
  UpdateAiMentorConfigurationTranslationsBody,
} from "~/api/generated-api";

/**
 * The form works on the API body plus the coaching scenario as raw text, because the scenario is
 * validated and converted on save rather than field by field.
 */
export type AiMentorConfigurationDraft = ReplaceAiMentorConfigurationBody & {
  coachingScenarioText?: string;
};
export type AiMentorConfigurationResponse = GetAiMentorConfigurationResponse["data"];
export type AiMentorConfigurationTranslationInput = UpdateAiMentorConfigurationTranslationsBody;
