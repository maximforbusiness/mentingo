import { SUPPORTED_LANGUAGES, isSupportedLanguage } from "@repo/shared";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";

import { DEFAULT_LANGUAGE } from "app/utils/default-language";

const E2E_LANGUAGE = SUPPORTED_LANGUAGES.EN;

/**
 * Locale dictionaries are discovered from the file system, so adding
 * `app/locales/<language>/translation.json` together with the language code in
 * `SUPPORTED_LANGUAGES` is enough to ship a new language — nothing here has to change.
 * `pnpm i18n:check` verifies that both sides stay in sync.
 */
const localeFiles = import.meta.glob<Record<string, unknown>>("./app/locales/*/translation.json", {
  eager: true,
  import: "default",
});

const resources = Object.fromEntries(
  Object.entries(localeFiles).flatMap(([filePath, messages]) => {
    const language = /\/locales\/([^/]+)\/translation\.json$/.exec(filePath)?.[1];
    if (!language || !isSupportedLanguage(language)) return [];
    return [[language, { translation: messages }] as const];
  }),
);

// eslint-disable-next-line import/no-named-as-default-member
i18n.use(initReactI18next).init({
  fallbackLng: SUPPORTED_LANGUAGES.EN,
  lng: import.meta.env.VITE_E2E === "true" ? E2E_LANGUAGE : DEFAULT_LANGUAGE,
  ns: ["translation"],
  defaultNS: "translation",
  interpolation: {
    escapeValue: false,
  },
  resources,
});

export default i18n;
