import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import type { Prisma } from '../generated/prisma/client';
import type { MediaEnrichmentSettings } from '../config/media-enrichment-settings';
import { enrichmentError } from './media-enrichment.error';
import { record } from './provider-http';

@Injectable()
export class MediaEnrichmentRepository {
  constructor(private readonly prisma: PrismaService) {}
  private async transaction<T>(
    run: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.prisma.client.$transaction(run, {
          isolationLevel: 'Serializable',
          timeout: 10000,
        });
      } catch (e) {
        if (
          typeof e === 'object' &&
          e &&
          'code' in e &&
          (e.code === 'P2034' || e.code === 'P2002')
        ) {
          if (attempt < 2) continue;
          enrichmentError('MEDIA_ENRICHMENT_BUSY', 409);
        }
        throw e;
      }
    }
    return enrichmentError('MEDIA_ENRICHMENT_BUSY', 409);
  }
  claimImageRetry(
    actor: string,
    id: string,
    settings: MediaEnrichmentSettings,
  ) {
    return this.transaction(async (tx) => {
      const operation = await tx.mediaEnrichmentOperation.findFirst({
        where: {
          id,
          ownerId: actor,
          kind: 'IMAGE',
          status: 'FAILED',
          mediaId: null,
        },
      });
      if (!operation) enrichmentError('OPERATION_RUNNING', 409);
      const input = record(operation.input),
        retries = Number(input.retryCount ?? 0);
      if (!Number.isInteger(retries) || retries >= 3)
        enrichmentError('IMAGE_RETRY_LIMIT', 409);
      const now = new Date();
      const running = await tx.mediaEnrichmentOperation.count({
        where: { status: 'RUNNING', expiresAt: { gt: now } },
      });
      if (running >= settings.concurrency)
        enrichmentError('MEDIA_ENRICHMENT_RATE_LIMIT', 429);
      return tx.mediaEnrichmentOperation.update({
        where: { id },
        data: {
          status: 'RUNNING',
          errorCode: null,
          expiresAt: new Date(now.getTime() + 300000),
          uploadRequest: randomUUID(),
          input: {
            ...input,
            retryCount: retries + 1,
          },
        },
      });
    });
  }
  entry(id: string) {
    return this.prisma.client.vocabularyEntry.findUnique({ where: { id } });
  }
  sense(id: string) {
    return this.prisma.client.vocabularySense.findUnique({
      where: { id },
      include: { entry: true },
    });
  }
  get(actor: string, id: string) {
    return this.prisma.client.mediaEnrichmentOperation.findFirst({
      where: { ownerId: actor, id },
      include: { media: true },
    });
  }
  key(actor: string, key: string) {
    return this.prisma.client.mediaEnrichmentOperation.findUnique({
      where: { ownerId_requestKey: { ownerId: actor, requestKey: key } },
      include: { media: true },
    });
  }
  async reserve(
    actor: string,
    key: string,
    inputHash: string,
    kind: 'IMAGE' | 'TTS',
    input: Prisma.InputJsonObject,
    characters: number,
    s: MediaEnrichmentSettings,
  ) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.prisma.client.$transaction(
          async (tx) => {
            const user = await tx.user.findUnique({
              where: { id: actor },
              select: { role: true, status: true },
            });
            if (user?.role !== 'ADMIN' || user.status !== 'ACTIVE')
              enrichmentError('MEDIA_ENRICHMENT_FORBIDDEN', 403);
            const previous = await tx.mediaEnrichmentOperation.findUnique({
              where: {
                ownerId_requestKey: { ownerId: actor, requestKey: key },
              },
            });
            if (previous) {
              if (previous.inputHash !== inputHash)
                enrichmentError('IDEMPOTENCY_CONFLICT', 409);
              return { operation: previous, fresh: false };
            }
            const duplicate = await tx.mediaEnrichmentOperation.findUnique({
              where: { ownerId_inputHash: { ownerId: actor, inputHash } },
            });
            if (duplicate) enrichmentError('DUPLICATE_INPUT', 409);
            const now = new Date(),
              day = new Date(now);
            day.setUTCHours(0, 0, 0, 0);
            const totals = await tx.mediaEnrichmentOperation.aggregate({
              where: { createdAt: { gte: day } },
              _count: true,
              _sum: { characters: true },
            });
            if (
              totals._count >= s.dailyRequests ||
              (totals._sum.characters ?? 0) + characters > s.dailyCharacters
            )
              enrichmentError('MEDIA_ENRICHMENT_BUDGET_EXCEEDED', 429);
            const recent = await tx.mediaEnrichmentOperation.count({
              where: {
                ownerId: actor,
                createdAt: { gte: new Date(now.getTime() - 60000) },
              },
            });
            const running = await tx.mediaEnrichmentOperation.count({
              where: { status: 'RUNNING', expiresAt: { gt: now } },
            });
            if (recent >= s.ratePerMinute || running >= s.concurrency)
              enrichmentError('MEDIA_ENRICHMENT_RATE_LIMIT', 429);
            const operation = await tx.mediaEnrichmentOperation.create({
              data: {
                ownerId: actor,
                requestKey: key,
                inputHash,
                kind,
                input,
                characters,
                uploadRequest: randomUUID(),
                expiresAt: new Date(now.getTime() + 300000),
              },
            });
            return { operation, fresh: true };
          },
          { isolationLevel: 'Serializable', timeout: 10000 },
        );
      } catch (e) {
        const code = typeof e === 'object' && e && 'code' in e ? e.code : '';
        if ((code === 'P2034' || code === 'P2002') && attempt < 2) continue;
        if (code === 'P2034' || code === 'P2002')
          enrichmentError('MEDIA_ENRICHMENT_BUSY', 409);
        throw e;
      }
    }
    enrichmentError('MEDIA_ENRICHMENT_BUSY', 409);
  }
  mark(
    id: string,
    status: 'STORING' | 'UNKNOWN' | 'FAILED',
    errorCode?: string,
  ) {
    return this.prisma.client.mediaEnrichmentOperation.updateMany({
      where: { id, status: { not: 'SUCCEEDED' } },
      data: { status, errorCode: errorCode ?? null },
    });
  }
  async complete(actor: string, id: string, mediaId: string) {
    return this.transaction(async (tx) => {
      const operation = await tx.mediaEnrichmentOperation.findFirst({
        where: { id, ownerId: actor },
      });
      if (!operation || (operation.mediaId && operation.mediaId !== mediaId))
        enrichmentError('MEDIA_ENRICHMENT_CONFLICT', 409);
      if (operation.status === 'SUCCEEDED') return operation;
      const result = await tx.mediaEnrichmentOperation.update({
        where: { id },
        data: { status: 'SUCCEEDED', mediaId, errorCode: null },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor,
          action: 'content.media.enrichment',
          targetType: 'MediaAsset',
          targetId: mediaId,
          metadata: { operationId: id, kind: operation.kind },
        },
      });
      return result;
    });
  }
}
