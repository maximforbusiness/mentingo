export const THRESHOLD = 20000;
export const MAX_TOKENS = 2000;
export const TOP_K_EMBEDDINGS = 1;
export const CHUNK_NEIGHBOURS = 2;
export const SIMILARITY_THRESHOLD = 0.3;

// The installed OpenAI adapter also needs forceReasoning for GPT-6 model IDs.
export const AI_MENTOR_REASONING_EFFORT = "low";
/**
 * The judge deliberates heavily: on a 14-point rubric it spends about eight thousand reasoning tokens
 * per attempt, which is 64 % of the tokens and almost all of the cost.
 *
 * Measured on 2026-12-05 against deepseek-v4.1-flash: medium 8 252 reasoning tokens, low 8 011, with
 * the same rubric and transcript. The knob therefore buys nothing on this provider and stays as an
 * override for providers where it does; cheaper judging has to come from the contract and the call
 * count, not from the effort setting.
 */
export const AI_JUDGE_REASONING_EFFORT = process.env.AI_JUDGE_REASONING_EFFORT ?? "medium";
