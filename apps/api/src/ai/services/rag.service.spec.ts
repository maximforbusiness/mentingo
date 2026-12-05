import { CHUNK_NEIGHBOURS, TOP_K_EMBEDDINGS } from "src/ai/ai.constants";
import { RagService } from "src/ai/services/rag.service";

import type { RagRepository } from "src/ai/repositories/rag.repository";
import type { AiRuntimeService } from "src/ai/services/ai-runtime.service";
import type { UUIDType } from "src/common";

const lessonId = "3f1c1b7e-5c2a-4a0e-9c5e-9a1c5d2e7b11" as UUIDType;

const createService = (overrides: { createEmbedding?: jest.Mock; findChunks?: jest.Mock }) => {
  const aiRuntimeService = {
    createEmbedding: overrides.createEmbedding ?? jest.fn().mockResolvedValue([0.1, 0.2]),
  } as unknown as AiRuntimeService;
  const ragRepository = {
    findTopKDocumentChunksWithNeighboursForAiMentorLesson:
      overrides.findChunks ?? jest.fn().mockResolvedValue([]),
  } as unknown as RagRepository;

  return { service: new RagService(ragRepository, aiRuntimeService), ragRepository };
};

describe("RagService", () => {
  it("returns the retrieved chunks tagged as system context", async () => {
    const { service, ragRepository } = createService({
      findChunks: jest.fn().mockResolvedValue([
        {
          content: "Handout about open questions",
          document_id: "document-1",
          chunk_index: 0,
          similarity_score: 0.81,
          file_name: "handout.pdf",
        },
      ]),
    });

    const { chunks } = await service.getContext("Tell me about my goal", lessonId);

    expect(
      ragRepository.findTopKDocumentChunksWithNeighboursForAiMentorLesson,
    ).toHaveBeenCalledWith(lessonId, [0.1, 0.2], TOP_K_EMBEDDINGS, CHUNK_NEIGHBOURS);
    expect(chunks).toEqual([
      {
        role: "system",
        content: "[RAG] Handout about open questions",
        documentId: "document-1",
        chunkIndex: 0,
        similarityScore: 0.81,
        fileName: "handout.pdf",
      },
    ]);
  });

  it("keeps the lesson working when the embedding provider is unavailable", async () => {
    const { service, ragRepository } = createService({
      createEmbedding: jest.fn().mockRejectedValue(new Error("404 page not found")),
    });

    await expect(service.getContext("Tell me about my goal", lessonId)).resolves.toEqual({
      chunks: [],
    });
    expect(
      ragRepository.findTopKDocumentChunksWithNeighboursForAiMentorLesson,
    ).not.toHaveBeenCalled();
  });
});
