import type { SupportedLanguages } from "@repo/shared";

export type PlaceholderMismatch = {
  key: string;
  missingVariables: string[];
  extraVariables: string[];
};

export type IncompletePlural = {
  base: string;
  missing: string[];
};

export type LocaleAudit = {
  locale: string;
  file: string;
  keyCount: number;
  missingCount: number;
  extraCount: number;
  emptyCount: number;
  untranslatedCount: number;
  incompletePluralCount: number;
  placeholderMismatchCount: number;
  missingKeys: string[];
  extraKeys: string[];
  placeholderMismatches: PlaceholderMismatch[];
  incompletePlurals: IncompletePlural[];
};

export type LocaleAuditError = {
  code: string;
  message: string;
  locale: string;
  key: string;
  sources?: string[];
  missingVariables?: string[];
  extraVariables?: string[];
  missingCategories?: string[];
};

export type LocaleAuditWarning = {
  code: string;
  message: string;
  locale: string;
  count: number;
  keys?: string[];
  entries?: IncompletePlural[];
};

export type LocalizationReport = {
  baseLocale: string;
  availableLocales: string[];
  baseKeyCount: number;
  baseKeys: Map<string, unknown>;
  supportedLanguages: string[];
  locales: LocaleAudit[];
  errors: LocaleAuditError[];
  warnings: LocaleAuditWarning[];
  stats: {
    webKeyUsages: number;
    apiKeyUsages: number;
    unresolvedKeys: number;
    unresolvedWebKeys: number;
    unresolvedApiKeys: number;
    apiProseMessageCount: number;
    apiProseOccurrences: number;
  };
};

export declare const BASE_LOCALE: string;
export declare const PLURAL_CATEGORIES: string[];
export declare const REQUIRED_PLURAL_CATEGORIES: Record<string, string[]>;

export declare function flattenTranslations(
  value: Record<string, unknown>,
  prefix?: string,
  out?: Map<string, unknown>,
): Map<string, unknown>;

export declare function loadSupportedLanguages(repoRoot: string): Promise<Map<string, string>>;

export declare function loadLocales(
  repoRoot: string,
): Promise<{ locales: Map<string, Map<string, unknown>>; fileNames: Map<string, string> }>;

export declare function auditI18n(options: { repoRoot: string }): Promise<LocalizationReport>;

export type { SupportedLanguages };
