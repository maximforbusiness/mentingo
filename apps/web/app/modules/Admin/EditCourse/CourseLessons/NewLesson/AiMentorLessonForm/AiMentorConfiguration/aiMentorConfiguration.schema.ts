import {
  AI_MENTOR_ROLEPLAY_DIFFICULTY,
  AI_MENTOR_TEACHING_STYLE,
  AI_MENTOR_TYPE,
  stripHtmlTags,
} from "@repo/shared";
import { z } from "zod";

import { parseCoachingScenarioText } from "./aiMentorConfiguration.coachingScenario";

import type { TFunction } from "i18next";

const optionalText = z.string().nullable().optional();

const requiredText = (t: TFunction) =>
  z
    .string()
    .refine(
      (value) => stripHtmlTags(value).trim().length > 0,
      t("adminCourseView.curriculum.lesson.aiMentorConfiguration.validation.required"),
    );

export const aiMentorConfigurationSchema = (t: TFunction) =>
  z
    .discriminatedUnion("type", [
      z.object({
        type: z.literal(AI_MENTOR_TYPE.TEACHER),
        taskGoal: requiredText(t),
        expertise: requiredText(t),
        contentScope: requiredText(t),
        teachingStyle: z.nativeEnum(AI_MENTOR_TEACHING_STYLE),
        feedbackGuidance: optionalText,
        openingInstruction: optionalText,
        additionalInstructions: optionalText,
      }),
      z.object({
        type: z.literal(AI_MENTOR_TYPE.ROLEPLAY),
        scenario: requiredText(t),
        aiRole: requiredText(t),
        learnerRole: requiredText(t),
        characterGoal: requiredText(t),
        difficulty: z.nativeEnum(AI_MENTOR_ROLEPLAY_DIFFICULTY),
        factsAndConstraints: optionalText,
        // The scenario is edited as JSON text; the object is produced by the mapper on save.
        clientScenario: z.any().nullable().optional(),
        disclosurePolicy: z.any().nullable().optional(),
        coachingScenarioText: z.string().optional(),
        openingInstruction: optionalText,
        additionalInstructions: optionalText,
      }),
    ])
    .superRefine((values, context) => {
      if (values.type !== AI_MENTOR_TYPE.ROLEPLAY) return;

      try {
        parseCoachingScenarioText(values.coachingScenarioText);
      } catch (error) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["coachingScenarioText"],
          message:
            error instanceof SyntaxError
              ? t(
                  "adminCourseView.curriculum.lesson.aiMentorConfiguration.coachingScenario.invalidJson",
                )
              : t(
                  "adminCourseView.curriculum.lesson.aiMentorConfiguration.coachingScenario.invalidShape",
                ),
        });
      }
    });
