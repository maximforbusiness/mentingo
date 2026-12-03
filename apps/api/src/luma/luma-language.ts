import type { SupportedLanguages } from "@repo/shared";

/**
 * Languages the hosted course-authoring service understands.
 *
 * This fork supports more interface languages than the vendor wire contract: `@mentingo/luma-sdk`
 * still declares seven languages, so a Russian authoring request is outside its type. The cast
 * below keeps the bridge compiling while keeping the gap visible in one place — when the SDK adds
 * `ru`, this helper disappears and the types line up on their own.
 */
export type LumaLanguage = "en" | "pl" | "de" | "lt" | "cs" | "es" | "fr";

export const toLumaLanguage = (language: SupportedLanguages): LumaLanguage =>
  language as LumaLanguage;
