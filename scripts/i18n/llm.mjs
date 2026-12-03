import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

/**
 * Minimal OpenAI-compatible chat client for the translation tooling.
 *
 * Model endpoints come from the local Pi configuration (`~/.pi/agent/models.json`), the same
 * registry the agent runtime uses, so `--model nv-kimi-k3.1-pro` resolves to whichever provider
 * serves that model without hardcoding URLs or keys in the repository.
 */

const PI_MODELS_FILE = path.join(homedir(), ".pi", "agent", "models.json");

export const DEFAULT_MODEL = "nv-kimi-k3.1-pro";

function readPiProviders() {
  try {
    return JSON.parse(readFileSync(PI_MODELS_FILE, "utf8")).providers ?? {};
  } catch {
    return {};
  }
}

function modelId(model) {
  return typeof model === "string" ? model : model?.id;
}

/** Finds the provider that serves `model`, falling back to env overrides. */
export function resolveModel({ model = DEFAULT_MODEL, provider } = {}) {
  const envBaseUrl = process.env.I18N_LLM_BASE_URL;
  const envApiKey = process.env.I18N_LLM_API_KEY;
  const envModel = process.env.I18N_LLM_MODEL;

  const requestedModel = envModel ?? model;
  const providers = readPiProviders();
  const candidates = provider ? [provider] : Object.keys(providers);

  for (const name of candidates) {
    const config = providers[name];
    if (!config) continue;
    const servesModel = (config.models ?? []).some((entry) => modelId(entry) === requestedModel);
    if (!servesModel) continue;
    return {
      model: requestedModel,
      provider: name,
      baseUrl: config.baseUrl.replace(/\/$/, ""),
      apiKey: config.apiKey ?? envApiKey ?? "",
    };
  }

  if (envBaseUrl) {
    return {
      model: requestedModel,
      provider: "env",
      baseUrl: envBaseUrl.replace(/\/$/, ""),
      apiKey: envApiKey ?? "",
    };
  }

  throw new Error(
    `No provider serves model "${requestedModel}". Set I18N_LLM_BASE_URL/I18N_LLM_API_KEY or pick a model from ${PI_MODELS_FILE}.`,
  );
}

const RETRYABLE_STATUS = new Set([408, 409, 425, 429, 500, 502, 503, 504, 529]);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function postChat(endpoint, apiKey, body, timeoutMs) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    const error = new Error(`HTTP ${response.status}: ${detail.slice(0, 300)}`);
    error.status = response.status;
    throw error;
  }

  return response.json();
}

/**
 * Sends a chat completion and returns the raw assistant text.
 * JSON mode is requested but tolerated when the endpoint rejects the parameter.
 * Gateway errors, rate limits and timeouts are retried with backoff: the proxy in front of the
 * hosted models rotates several upstream keys, so a single 5xx is normal and not fatal.
 */
export async function complete({
  endpoint,
  apiKey,
  model,
  messages,
  temperature = 0,
  timeoutMs = 300_000,
  attempts = 4,
}) {
  const base = { model, messages, temperature };
  const url = `${endpoint}/chat/completions`;
  let lastError;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      let payload;
      try {
        payload = await postChat(
          url,
          apiKey,
          { ...base, response_format: { type: "json_object" }, max_tokens: 8192 },
          timeoutMs,
        );
      } catch (error) {
        if (error.status !== 400) throw error;
        // Endpoints that reject JSON mode still answer plain completions.
        payload = await postChat(url, apiKey, { ...base, max_tokens: 8192 }, timeoutMs);
      }
      const content = payload?.choices?.[0]?.message?.content;
      if (typeof content !== "string" || !content.trim()) {
        throw new Error("Empty completion");
      }
      return { content, usage: payload.usage };
    } catch (error) {
      lastError = error;
      const retryable = error.status === undefined || RETRYABLE_STATUS.has(error.status);
      if (!retryable || attempt === attempts) break;
      const delay = 2_000 * 3 ** (attempt - 1);
      await sleep(delay);
    }
  }

  throw lastError;
}

/** Parses a JSON payload from the model, tolerating code fences and surrounding prose. */
export function parseJsonPayload(content) {
  const trimmed = content
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start === -1 || end === -1 || end <= start) {
      throw new Error(`Response is not JSON: ${trimmed.slice(0, 200)}`);
    }
    return JSON.parse(trimmed.slice(start, end + 1));
  }
}
