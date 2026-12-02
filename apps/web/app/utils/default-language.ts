import { SUPPORTED_LANGUAGES, isSupportedLanguage, type SupportedLanguages } from "@repo/shared";

/**
 * Language the app starts in before a user preference (or tenant default) is known.
 *
 * Deployments override it with `VITE_DEFAULT_LANGUAGE`; unsupported or empty values fall
 * back to English so a typo cannot leave the interface without a locale at all.
 */
const configuredLanguage = import.meta.env.VITE_DEFAULT_LANGUAGE;

export const DEFAULT_LANGUAGE: SupportedLanguages =
  typeof configuredLanguage === "string" && isSupportedLanguage(configuredLanguage)
    ? configuredLanguage
    : SUPPORTED_LANGUAGES.EN;
