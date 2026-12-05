import * as aiEsm from "src/ai/utils/ai-esm";
import { OPENAI_MODELS } from "src/ai/utils/ai.type";

import { AiService } from "./ai.service";

import type { CurrentUserType } from "src/common/types/current-user.type";

const createService = (streamText: jest.Mock) => {
  jest.spyOn(aiEsm, "loadAiSdk").mockResolvedValue({
    streamText,
    Output: { array: jest.fn() },
    jsonSchema: jest.fn(),
  } as never);

  return new AiService(
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    { getOpenAI: jest.fn().mockResolvedValue(jest.fn()) } as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    { checkLearnerMessage: jest.fn().mockResolvedValue(null) } as never,
  );
};

const collect = async (stream: AsyncIterable<string>) => {
  const chunks: string[] = [];
  for await (const chunk of stream) chunks.push(chunk);
  return chunks.join("");
};

const runStream = (
  service: AiService,
  abortSignal?: AbortSignal,
): Promise<{ textStream: AsyncIterable<string> }> =>
  service["streamCoreMentorChat"]({
    data: { threadId: "thread-1", content: "Learner answer", abortSignal },
    model: OPENAI_MODELS.MENTOR,
    currentUser: { userId: "user-1", tenantId: "tenant-1" } as CurrentUserType,
    isVoiceMentor: false,
    prompt: [],
    generationConfig: { temperature: 0.8, topK: 50, topP: 0.8 },
    persistOnFinish: false,
  });

describe("Core mentor text stream", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("passes a normal reply through without regenerating", async () => {
    const streamText = jest.fn().mockReturnValue({
      textStream: (async function* () {
        yield "Здравствуйте. ";
        yield "Не понимаю, зачем я здесь.";
      })(),
    });
    const service = createService(streamText);

    const result = await runStream(service);

    await expect(collect(result.textStream)).resolves.toBe(
      "Здравствуйте. Не понимаю, зачем я здесь.",
    );
    expect(streamText).toHaveBeenCalledTimes(1);
  });

  it("regenerates once when the provider finishes without text", async () => {
    const streamText = jest
      .fn()
      .mockReturnValueOnce({
        textStream: (async function* () {})(),
      })
      .mockReturnValueOnce({
        textStream: (async function* () {
          yield "Да, пожалуй.";
        })(),
      });
    const service = createService(streamText);

    const result = await runStream(service);

    await expect(collect(result.textStream)).resolves.toBe("Да, пожалуй.");
    expect(streamText).toHaveBeenCalledTimes(2);
  });

  it("does not regenerate when the learner interrupted the turn", async () => {
    const abortSignal = AbortSignal.abort();
    const streamText = jest.fn().mockReturnValue({
      textStream: (async function* () {})(),
    });
    const service = createService(streamText);

    const result = await runStream(service, abortSignal);

    await expect(collect(result.textStream)).resolves.toBe("");
    expect(streamText).toHaveBeenCalledTimes(1);
  });
});
