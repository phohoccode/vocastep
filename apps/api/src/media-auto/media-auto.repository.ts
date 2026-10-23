import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma, type MediaAutoItem } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { editorialTopicInclude } from '../admin/publication.service';
import { enrichmentError } from '../media-enrichment/media-enrichment.error';
import { json } from '../learning/learning.engine';
import type { AutoStartDto } from './media-auto.dto';
import type { AutoTarget } from './media-auto.types';
import { targetRevision } from './media-auto.policy';

export const autoTopicInclude = {
  ...editorialTopicInclude,
  vocabulary: { ...editorialTopicInclude.vocabulary, take: 2001 },
} satisfies Prisma.TopicInclude;

@Injectable()
export class MediaAutoRepository {
  constructor(private readonly prisma: PrismaService) {}
  async transaction<T>(
    work: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    for (let n = 0; ; n++) {
      try {
        return await this.prisma.client.$transaction(work, {
          isolationLevel: 'Serializable',
          timeout: 15000,
        });
      } catch (e) {
        const code = e && typeof e === 'object' && 'code' in e ? e.code : '';
        if (['P2034', 'P2002'].includes(String(code))) {
          if (n < 2) continue;
          enrichmentError('AUTO_MEDIA_BUSY', 409);
        }
        throw e;
      }
    }
  }
  topic(id: string) {
    return this.prisma.client.topic.findUnique({
      where: { id },
      include: autoTopicInclude,
    });
  }
  async library(senseIds: string[], entryIds: string[]) {
    const ids = new Set<string>();
    // Bound each query; no page-50 cutoff and no per-sense DB lookup.
    for (
      let offset = 0;
      offset < Math.max(senseIds.length, entryIds.length);
      offset += 100
    ) {
      const senses = senseIds.slice(offset, offset + 100),
        entries = entryIds.slice(offset, offset + 100);
      const provenance = await this.prisma.client.$queryRaw<
        { id: string }[]
      >(Prisma.sql`
        SELECT id FROM MediaAsset WHERE status = 'APPROVED' AND (
        JSON_UNQUOTE(JSON_EXTRACT(enrichmentProvenance, '$.senseId')) IN (${Prisma.join(senses.length ? senses : [''])})
        OR JSON_UNQUOTE(JSON_EXTRACT(enrichmentProvenance, '$.entryId')) IN (${Prisma.join(entries.length ? entries : [''])}))
        LIMIT 20001`);
      const linked = await this.prisma.client.mediaAsset.findMany({
        where: {
          status: 'APPROVED',
          OR: [
            { senseImages: { some: { id: { in: senses } } } },
            { pronunciationEntries: { some: { id: { in: entries } } } },
            { id: { in: provenance.map((p) => p.id) } },
          ],
        },
        select: { id: true },
        take: 20001,
      });
      if (provenance.length > 20000 || linked.length > 20000)
        enrichmentError('AUTO_MEDIA_LIBRARY_TOO_LARGE', 413);
      linked.forEach((p) => ids.add(p.id));
      if (ids.size > 20000)
        enrichmentError('AUTO_MEDIA_LIBRARY_TOO_LARGE', 413);
    }
    return this.prisma.client.mediaAsset.findMany({
      where: { id: { in: [...ids] } },
      orderBy: { id: 'asc' },
      include: {
        enrichmentOperation: { select: { input: true } },
        senseImages: { select: { id: true } },
        pronunciationEntries: { select: { id: true } },
      },
    });
  }
  key(actor: string, key: string) {
    return this.prisma.client.mediaAutoRun.findUnique({
      where: { ownerId_requestKey: { ownerId: actor, requestKey: key } },
    });
  }
  get(actor: string, id: string) {
    return this.prisma.client.mediaAutoRun.findFirst({
      where: { ownerId: actor, id },
    });
  }
  items(runId: string, status?: string) {
    return this.prisma.client.mediaAutoItem.findMany({
      where: { runId, status },
      orderBy: { ordinal: 'asc' },
    });
  }
  pagedItems(runId: string, page: number, limit: number, status?: string) {
    return this.prisma.client.$transaction(
      async (tx) => ({
        records: await tx.mediaAutoItem.findMany({
          where: { runId, status },
          orderBy: { ordinal: 'asc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
        total: await tx.mediaAutoItem.count({ where: { runId, status } }),
      }),
      { isolationLevel: 'RepeatableRead' },
    );
  }
  assets(ids: string[]) {
    return this.prisma.client.mediaAsset.findMany({
      where: { id: { in: ids } },
    });
  }
  item(runId: string, id: string) {
    return this.prisma.client.mediaAutoItem.findFirst({ where: { runId, id } });
  }
  operation(actor: string, key: string) {
    return this.prisma.client.mediaEnrichmentOperation.findUnique({
      where: { ownerId_requestKey: { ownerId: actor, requestKey: key } },
      include: { media: true },
    });
  }
  reservedCharacters(actor: string, keys: string[]) {
    return this.prisma.client.mediaEnrichmentOperation.aggregate({
      where: { ownerId: actor, requestKey: { in: keys } },
      _sum: { characters: true },
    });
  }
  create(
    actor: string,
    topicId: string,
    key: string,
    hash: string,
    input: AutoStartDto,
    targets: AutoTarget[],
  ) {
    return this.transaction(async (tx) => {
      const previous = await tx.mediaAutoRun.findUnique({
        where: { ownerId_requestKey: { ownerId: actor, requestKey: key } },
      });
      if (previous) {
        if (previous.inputHash !== hash)
          enrichmentError('IDEMPOTENCY_CONFLICT', 409);
        return previous;
      }
      if (
        await tx.mediaAutoRun.findUnique({
          where: { ownerId_inputHash: { ownerId: actor, inputHash: hash } },
        })
      )
        enrichmentError('AUTO_MEDIA_DUPLICATE_RUN', 409);
      const user = await tx.user.findUnique({ where: { id: actor } });
      if (user?.role !== 'ADMIN' || user.status !== 'ACTIVE')
        enrichmentError('FORBIDDEN', 403);
      const topic = await tx.topic.findUnique({
        where: { id: topicId },
        include: autoTopicInclude,
      });
      if (
        !topic ||
        topic.vocabulary.length > 2000 ||
        topic.vocabulary.length !==
          targets.filter((t) => t.type === 'IMAGE').length ||
        targets.some(
          (t) => targetRevision(topic, t.type, t.targetId) !== t.revision,
        )
      )
        enrichmentError('AUTO_MEDIA_STALE', 409);
      const run = await tx.mediaAutoRun.create({
        data: {
          ownerId: actor,
          topicId,
          requestKey: key,
          inputHash: hash,
          revision: input.revision,
          options: json(input),
          items: {
            create: targets.map((target, ordinal) => ({
              ordinal,
              type: target.type,
              targetId: target.targetId,
              snapshot: json(target),
              status:
                !target.eligible || !target.missing ? 'SKIPPED' : 'PENDING',
              errorCode: !target.eligible ? target.reasons[0] : null,
              result: json({
                candidates: input.modes.includes('REUSE')
                  ? target.candidates
                  : [],
                errors: [],
              }),
              operationKey: randomUUID(),
            })),
          },
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: actor,
          action: 'content.media.auto.start',
          targetType: 'MediaAutoRun',
          targetId: run.id,
          metadata: { count: targets.length, modes: input.modes },
        },
      });
      return run;
    });
  }
  async claim(actor: string, id: string) {
    const token = randomUUID(),
      now = new Date();
    const result = await this.prisma.client.mediaAutoRun.updateMany({
      where: {
        id,
        ownerId: actor,
        OR: [{ leaseUntil: null }, { leaseUntil: { lte: now } }],
      },
      data: { leaseToken: token, leaseUntil: new Date(now.getTime() + 600000) },
    });
    if (!result.count) enrichmentError('AUTO_MEDIA_BUSY', 409);
    return token;
  }
  async save(
    actor: string,
    item: MediaAutoItem,
    token: string,
    data: Prisma.MediaAutoItemUpdateInput,
    retry = false,
  ) {
    return this.transaction(async (tx) => {
      const lease = await tx.mediaAutoRun.findFirst({
        where: {
          id: item.runId,
          ownerId: actor,
          leaseToken: token,
          leaseUntil: { gt: new Date() },
        },
      });
      if (!lease) enrichmentError('AUTO_MEDIA_BUSY', 409);
      const result = await tx.mediaAutoItem.update({
        where: { id: item.id },
        data,
      });
      if (retry)
        await tx.auditLog.create({
          data: {
            actorId: actor,
            action: 'content.media.auto.retry',
            targetType: 'MediaAutoItem',
            targetId: item.id,
            metadata: { runId: item.runId },
          },
        });
      return result;
    });
  }
  release(id: string, token: string) {
    return this.prisma.client.mediaAutoRun.updateMany({
      where: { id, leaseToken: token },
      data: { leaseToken: null, leaseUntil: null },
    });
  }
  media(id: string) {
    return this.prisma.client.mediaAsset.findUnique({ where: { id } });
  }
  receipt(actor: string, key: string) {
    return this.prisma.client.mediaAutoAttachment.findUnique({
      where: { ownerId_requestKey: { ownerId: actor, requestKey: key } },
    });
  }
}
