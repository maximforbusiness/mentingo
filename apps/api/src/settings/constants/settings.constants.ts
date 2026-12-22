import {
  LEADERBOARD_VISIBILITY,
  SUPPORTED_LANGUAGES,
  isSupportedLanguage,
  type SupportedLanguages,
} from "@repo/shared";

const DEFAULT_COMPANY_INFORMATION = {
  companyName: "",
  companyShortName: "",
  registeredAddress: "",
  taxNumber: "",
  emailAddress: "",
  courtRegisterNumber: "",
};

export const DEFAULT_LIVE_TRAINING_MAX_PARALLEL_SESSIONS = 5;

export const DEFAULT_GLOBAL_SETTINGS = {
  unregisteredUserQAAccessibility: false,
  QAEnabled: false,
  unregisteredUserNewsAccessibility: false,
  newsEnabled: false,
  unregisteredUserArticlesAccessibility: false,
  articlesEnabled: false,
  learningPathsEnabled: false,
  unregisteredUserCoursesAccessibility: false,
  modernCourseListEnabled: true,
  publicCoursePreviewEnabled: false,
  featuredCourseId: null,
  courseDiscussionsEnabled: false,
  forumEnabled: false,
  gamificationEnabled: false,
  leaderboardsEnabled: false,
  leaderboardVisibility: LEADERBOARD_VISIBILITY.CLOSED,
  calendarEnabled: true,
  liveTrainingEnabled: false,
  liveTrainingMaxParallelSessions: DEFAULT_LIVE_TRAINING_MAX_PARALLEL_SESSIONS,
  companyInformation: DEFAULT_COMPANY_INFORMATION,
  certificateBackgroundImage: null,
  platformLogoS3Key: null,
  loginBackgroundImageS3Key: null,
  platformSimpleLogoS3Key: null,
  MFAEnforcedRoles: [],
  defaultCourseCurrency: "pln",
  inviteOnlyRegistration: true,
  primaryColor: null,
  contrastColor: null,
  backgroundColor: null,
  accentColor: null,
  loginPageFiles: [],
};

/**
 * Язык интерфейса и разговора для новых пользователей. Развёртывание задаёт его через
 * `DEFAULT_USER_LANGUAGE`, чтобы ученик не попадал в английский интерфейс; без переменной
 * (и при опечатке) остаётся английский.
 *
 * Читается при каждом вызове, а не один раз при загрузке модуля: сид-скрипты вызывают
 * `dotenv.config()` уже после импортов, и вычисленный на импорте язык остался бы английским.
 */
export function getDefaultUserLanguage(): SupportedLanguages {
  const configured = process.env.DEFAULT_USER_LANGUAGE;
  return configured && isSupportedLanguage(configured) ? configured : SUPPORTED_LANGUAGES.EN;
}

export function getDefaultStudentSettings() {
  return {
    language: getDefaultUserLanguage(),
    isMFAEnabled: false,
    MFASecret: null,
  };
}

export function getDefaultAdminSettings() {
  return {
    ...getDefaultStudentSettings(),
    adminNewUserNotification: true,
    adminFinishedCourseNotification: false,
    adminOverdueCourseNotification: false,
    configWarningDismissed: false,
  };
}

export const ALLOWED_CURRENCIES = ["pln", "eur", "gbp", "usd"] as const;

export const GLOBAL_SETTINGS_NOT_FOUND_MESSAGE = "common.toast.globalSettingsNotFound";

export const USER_SETTINGS_NOT_FOUND_MESSAGE = "settings.toast.error.userSettingsNotFound";

export const COMPANY_INFORMATION_NOT_FOUND_MESSAGE = "Company information not found";
