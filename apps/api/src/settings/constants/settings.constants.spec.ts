import {
  getDefaultAdminSettings,
  getDefaultStudentSettings,
  getDefaultUserLanguage,
} from "./settings.constants";

describe("default language of new users", () => {
  const previous = process.env.DEFAULT_USER_LANGUAGE;

  afterEach(() => {
    if (previous === undefined) delete process.env.DEFAULT_USER_LANGUAGE;
    else process.env.DEFAULT_USER_LANGUAGE = previous;
  });

  it("uses the configured deployment language", () => {
    process.env.DEFAULT_USER_LANGUAGE = "ru";

    expect(getDefaultStudentSettings().language).toBe("ru");
    expect(getDefaultAdminSettings().language).toBe("ru");
  });

  it("reads the variable on each call, so dotenv config after imports still counts", () => {
    delete process.env.DEFAULT_USER_LANGUAGE;
    expect(getDefaultUserLanguage()).toBe("en");

    process.env.DEFAULT_USER_LANGUAGE = "ru";
    expect(getDefaultUserLanguage()).toBe("ru");

    process.env.DEFAULT_USER_LANGUAGE = "pl";
    expect(getDefaultUserLanguage()).toBe("pl");
  });

  it("falls back to English when the variable is empty or unknown", () => {
    process.env.DEFAULT_USER_LANGUAGE = "";
    expect(getDefaultStudentSettings().language).toBe("en");

    process.env.DEFAULT_USER_LANGUAGE = "klingon";
    expect(getDefaultAdminSettings().language).toBe("en");
  });
});
