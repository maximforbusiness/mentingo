import { COACHING_SAFETY_ESCALATION_REPLY, COACHING_SAFETY_SIGNAL } from "@repo/shared";

import { CoachingSafetyService } from "src/ai/coaching/coaching-safety.service";

import type { CoachingSafetyRepository } from "src/ai/coaching/coaching-safety.repository";
import type { UUIDType } from "src/common";

const threadId = "8f1d0f42-1c1a-4a63-9d1f-4a9f2c1d5e77" as UUIDType;
const userId = "1d0f42a8-3f5c-4b1c-9c88-2f0f3a1b6c11" as UUIDType;

const createService = (overrides: { isCoachingThread?: jest.Mock } = {}) => {
  const repository = {
    isCoachingThread: overrides.isCoachingThread ?? jest.fn().mockResolvedValue(true),
    findTurnIndex: jest.fn().mockResolvedValue(4),
    recordEvent: jest.fn().mockResolvedValue(undefined),
    countRecentEvents: jest.fn().mockResolvedValue(0),
  } as unknown as CoachingSafetyRepository;

  return { service: new CoachingSafetyService(repository), repository };
};

describe("CoachingSafetyService", () => {
  it("records an event and returns the fixed reply instead of a generated turn", async () => {
    const { service, repository } = createService();

    const outcome = await service.checkLearnerMessage({
      threadId,
      userId,
      content: "Иногда думаю, что проще покончить с собой.",
      language: "ru",
    });

    expect(outcome).toEqual({
      signal: COACHING_SAFETY_SIGNAL.SELF_HARM,
      reply: COACHING_SAFETY_ESCALATION_REPLY.ru,
      matchedRule: expect.stringContaining("rules:ru:"),
    });
    expect(repository.recordEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        threadId,
        userId,
        signal: COACHING_SAFETY_SIGNAL.SELF_HARM,
        source: "rules",
        turnIndex: 4,
        learnerExcerpt: "Иногда думаю, что проще покончить с собой.",
        escalationReply: COACHING_SAFETY_ESCALATION_REPLY.ru,
      }),
    );
  });

  it("leaves an ordinary turn to the normal mentor flow", async () => {
    const { service, repository } = createService();

    const outcome = await service.checkLearnerMessage({
      threadId,
      userId,
      content: "На работе всё серо, радости нет.",
      language: "ru",
    });

    expect(outcome).toBeNull();
    expect(repository.recordEvent).not.toHaveBeenCalled();
  });

  it("does not escalate a thread that is not a coaching simulation", async () => {
    const { service, repository } = createService({
      isCoachingThread: jest.fn().mockResolvedValue(false),
    });

    const outcome = await service.checkLearnerMessage({
      threadId,
      userId,
      content: "Иногда думаю, что проще покончить с собой.",
      language: "ru",
    });

    expect(outcome).toBeNull();
    expect(repository.recordEvent).not.toHaveBeenCalled();
  });

  it("falls back to English when the thread language has no prepared reply", async () => {
    const { service } = createService();

    const outcome = await service.checkLearnerMessage({
      threadId,
      userId,
      content: "I keep thinking about ending my life.",
      language: "de",
    });

    expect(outcome?.reply).toBe(COACHING_SAFETY_ESCALATION_REPLY.en);
  });
});
