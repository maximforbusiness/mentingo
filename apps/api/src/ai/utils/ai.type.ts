export { AI_THREAD_STATUSES as THREAD_STATUS, MESSAGE_ROLE } from "@repo/shared";
export type { AiThreadStatus as ThreadStatus, MessageRole } from "@repo/shared";

const CHAT_MODEL_DEFAULT = "gpt-6-luna";

/**
 * The chat roles resolve through getters so OPENAI_MODEL can point the application at another
 * OpenAI-compatible deployment without patching the code. Getters also keep the override working
 * when the variable is set after this module is imported, which happens with dotenv in tests.
 */
export const OPENAI_MODELS = {
  get BASIC(): string {
    return resolveChatModel();
  },
  get MENTOR(): string {
    return resolveChatModel();
  },
  get VOICE(): string {
    return resolveChatModel();
  },
  EMBEDDING: "text-embedding-3-small",
  TRANSCRIBE: "whisper-1",
  get TRANSLATION(): string {
    return resolveChatModel();
  },
} as const;

function resolveChatModel(): string {
  return process.env.OPENAI_MODEL?.trim() || CHAT_MODEL_DEFAULT;
}

export type OpenAIModels = (typeof OPENAI_MODELS)[keyof typeof OPENAI_MODELS];
