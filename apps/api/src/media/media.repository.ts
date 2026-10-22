import { Injectable } from '@nestjs/common';
import type {
  MediaAsset,
  MediaUploadIntent,
  Prisma,
} from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { mediaError } from './media-error';

export abstract class MediaRepository {
  abstract create(
    data: Prisma.MediaUploadIntentUncheckedCreateInput,
  ): Promise<MediaUploadIntent>;
  abstract intent(id: string, actor: string): Promise<MediaUploadIntent | null>;
  abstract media(id: string): Promise<MediaAsset | null>;
  abstract finalize(
    id: string,
    actor: string,
    _now: Date,
    data: Prisma.MediaAssetUncheckedCreateInput,
  ): Promise<MediaAsset>;
  abstract cancel(id: string, actor: string): Promise<MediaUploadIntent>;
  abstract outstanding(actor: string): Promise<MediaUploadIntent[]>;
  abstract byRequest(
    actor: string,
    requestId: string,
  ): Promise<MediaUploadIntent | null>;
}
@Injectable()
export class PrismaMediaRepository extends MediaRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }
  byRequest(actor: string, requestId: string) {
    return this.prisma.client.mediaUploadIntent.findUnique({
      where: { createdById_requestId: { createdById: actor, requestId } },
    });
  }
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
        const code =
          typeof e === 'object' && e && 'code' in e ? e.code : undefined;
        if ((code === 'P2034' || code === 'P2002') && attempt < 2) continue;
        if (code === 'P2034' || code === 'P2002')
          mediaError('UPLOAD_CONFLICT', 409);
        throw e;
      }
    }
    mediaError('UPLOAD_CONFLICT', 409);
  }
  create(data: Prisma.MediaUploadIntentUncheckedCreateInput) {
    return this.transaction(async (tx) => {
      const existing = await tx.mediaUploadIntent.findUnique({
        where: {
          createdById_requestId: {
            createdById: data.createdById,
            requestId: data.requestId,
          },
        },
      });
      if (existing) return existing;
      const count = await tx.mediaUploadIntent.count({
        where: {
          createdById: data.createdById,
          finalizedAt: null,
          cancelledAt: null,
          expiresAt: { gt: new Date() },
        },
      });
      if (count >= 10) mediaError('UPLOAD_QUOTA_EXCEEDED', 429);
      return tx.mediaUploadIntent.create({ data });
    });
  }
  intent(id: string, actor: string) {
    return this.prisma.client.mediaUploadIntent.findFirst({
      where: { id, createdById: actor },
    });
  }
  media(id: string) {
    return this.prisma.client.mediaAsset.findUnique({ where: { id } });
  }
  finalize(
    id: string,
    actor: string,
    _now: Date,
    data: Prisma.MediaAssetUncheckedCreateInput,
  ) {
    return this.transaction(async (tx) => {
      const finalizedAt = new Date();
      const intent = await tx.mediaUploadIntent.findFirst({
        where: { id, createdById: actor },
      });
      if (!intent) mediaError('UPLOAD_INVALID_INTENT', 404);
      if (intent.finalizedAt) {
        const existing = await tx.mediaAsset.findUnique({
          where: { id: intent.assetId },
        });
        if (existing) return existing;
        mediaError('UPLOAD_CONFLICT', 409);
      }
      if (intent.cancelledAt) mediaError('UPLOAD_INVALID_INTENT', 404);
      if (intent.expiresAt <= finalizedAt) mediaError('UPLOAD_EXPIRED', 410);
      const changed = await tx.mediaUploadIntent.updateMany({
        where: {
          id,
          finalizedAt: null,
          cancelledAt: null,
          expiresAt: { gt: finalizedAt },
        },
        data: { finalizedAt },
      });
      if (changed.count !== 1) mediaError('UPLOAD_CONFLICT', 409);
      const media = await tx.mediaAsset.create({ data });
      await tx.auditLog.create({
        data: {
          actorId: actor,
          action: 'content.media.upload',
          targetType: 'MediaAsset',
          targetId: media.id,
        },
      });
      return media;
    });
  }
  cancel(id: string, actor: string) {
    return this.transaction(async (tx) => {
      const intent = await tx.mediaUploadIntent.findFirst({
        where: { id, createdById: actor },
      });
      if (!intent) mediaError('UPLOAD_INVALID_INTENT', 404);
      if (intent.finalizedAt) mediaError('UPLOAD_CONFLICT', 409);
      return tx.mediaUploadIntent.update({
        where: { id },
        data: { cancelledAt: intent.cancelledAt ?? new Date() },
      });
    });
  }
  outstanding(actor: string) {
    return this.prisma.client.mediaUploadIntent.findMany({
      where: { createdById: actor, finalizedAt: null },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }
}
