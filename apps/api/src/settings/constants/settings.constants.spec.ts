type SettingsConstants = typeof import("./settings.constants");

function loadConstants(configuredLanguage?: string): SettingsConstants {
  const previous = process.env.DEFAULT_USER_LANGUAGE;
  if (configuredLanguage === undefined) delete process.env.DEFAULT_USER_LANGUAGE;
  else process.env.DEFAULT_USER_LANGUAGE = configuredLanguage;

  try {
    let loaded: SettingsConstants | undefined;
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      loaded = require("./settings.constants") as SettingsConstants;
    });
    if (!loaded) throw new Error("settings.constants did not load");
    return loaded;
  } finally {
    if (previous === undefined) delete process.env.DEFAULT_USER_LANGUAGE;
    else process.env.DEFAULT_USER_LANGUAGE = previous;
  }
}

describe("DEFAULT_STUDENT_SETTINGS.language", () => {
  it("uses the configured deployment language for new users", () => {
    expect(loadConstants("ru").DEFAULT_STUDENT_SETTINGS.language).toBe("ru");
    expect(loadConstants("ru").DEFAULT_ADMIN_SETTINGS.language).toBe("ru");
  });

  it("falls back to English when the variable is empty or unknown", () => {
    expect(loadConstants(undefined).DEFAULT_STUDENT_SETTINGS.language).toBe("en");
    expect(loadConstants("").DEFAULT_STUDENT_SETTINGS.language).toBe("en");
    expect(loadConstants("klingon").DEFAULT_STUDENT_SETTINGS.language).toBe("en");
  });
});
