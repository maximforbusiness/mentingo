import { registerAs } from "@nestjs/config";

/** Read-only catalog settings registered through Nest's ConfigModule. */
export default registerAs("helpdesk", () => {
  const env = process.env;
  const enabledFlag = env.HELPDESK_ENABLED?.trim().toLowerCase();
  if (enabledFlag !== undefined && enabledFlag !== "true" && enabledFlag !== "false") {
    throw new Error("HELPDESK_ENABLED must be true or false");
  }

  // The catalog is self-hosted, so an unset origin disables retrieval: there is no bundled vendor
  // default. Enabling the feature explicitly still requires an origin to call.
  const configuredOrigin = env.HELPDESK_API_URL?.trim() ?? "";
  const enabled = enabledFlag ? enabledFlag === "true" : configuredOrigin.length > 0;

  if (enabled && !configuredOrigin) {
    throw new Error("HELPDESK_API_URL is required when HELPDESK_ENABLED is true");
  }

  const appVersion = env.HELPDESK_APP_VERSION?.trim();
  const versionSetting = appVersion ? { appVersion } : {};

  if (!configuredOrigin) return { enabled: false, baseURL: null, ...versionSetting };

  let url: URL;
  try {
    url = new URL(configuredOrigin);
  } catch {
    throw new Error("HELPDESK_API_URL must be an HTTPS origin or local HTTP origin");
  }

  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    (url.protocol !== "https:" && !(url.protocol === "http:" && loopback)) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/"
  ) {
    throw new Error("HELPDESK_API_URL must be an HTTPS origin or local HTTP origin");
  }

  return {
    enabled,
    baseURL: url.origin,
    ...versionSetting,
  };
});
