import { Injectable, Logger } from "@nestjs/common";

import { CHUNK_NEIGHBOURS, TOP_K_EMBEDDINGS } from "src/ai/ai.constants";
import { RagRepository } from "src/ai/repositories/rag.repository";
import { AiRuntimeService } from "src/ai/services/ai-runtime.service";
import { MESSAGE_ROLE } from "src/ai/utils/ai.type";

import type { MessageRole } from "src/ai/utils/ai.type";
import type { UUIDType } from "src/common";

@Injectable()
export class RagService {
  private readonly logger = new Logger(RagService.name);

  constructor(
    private readonly ragRepository: RagRepository,
    private readonly aiRuntimeService: AiRuntimeService,
  ) {}

  /**
   * Retrieval is optional context for the mentor: when the embedding provider is unavailable or
   * misconfigured the lesson must keep working without it instead of failing the whole reply.
   */
  async getContext(
    content: string,
    lessonId: UUIDType,
    neighbours: number = CHUNK_NEIGHBOURS,
  ): Promise<{
    chunks: {
      role: MessageRole;
      content: string;
      documentId: unknown;
      chunkIndex: unknown;
      similarityScore: unknown;
      fileName: unknown;
    }[];
  }> {
    let embedding: number[];

    try {
      embedding = await this.getEmbedding(content);
    } catch (error) {
      this.logger.warn(
        `Skipping lesson context because the embedding request failed: ${error instanceof Error ? error.message : String(error)}`,
      );
      return { chunks: [] };
    }

    const chunks = await this.ragRepository.findTopKDocumentChunksWithNeighboursForAiMentorLesson(
      lessonId,
      embedding,
      TOP_K_EMBEDDINGS,
      neighbours,
    );

    return {
      chunks: chunks.map((chunk) => ({
        role: MESSAGE_ROLE.SYSTEM as MessageRole,
        content: `[RAG] ${chunk.content}` as string,
        documentId: chunk.document_id,
        chunkIndex: chunk.chunk_index,
        similarityScore: chunk.similarity_score,
        fileName: chunk.file_name,
      })),
    };
  }

  private async getEmbedding(content: string) {
    return this.aiRuntimeService.createEmbedding(content);
  }

  async getEmbeddings(contents: string[]) {
    return this.aiRuntimeService.createEmbeddings(contents);
  }

  async getAISdkOpenAI() {
    return this.aiRuntimeService.getAISdkOpenAI();
  }
}
