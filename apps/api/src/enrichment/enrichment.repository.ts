import {
  Injectable,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { Prisma } from '../generated/prisma/client';
import { AdminUnitOfWork } from '../admin/admin.repository';
import { EnrichmentException } from './enrichment.error';
import type {
  EnrichmentEntryTargetDto,
  EnrichmentTargetDto,
} from './enrichment.dto';
import { createHash } from 'node:crypto';

const ordered = (value: unknown): unknown => {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(ordered);
  if (typeof value === 'object' && value !== null)
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, item]) => [key, ordered(item)]),
    );
  return value;
};
export const hash = (value: unknown) =>
  createHash('sha256')
    .update(JSON.stringify(ordered(value)))
    .digest('hex');
export const json = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;

export class EnrichmentUnitOfWork extends AdminUnitOfWork {
  constructor(private readonly client: Prisma.TransactionClient) {
    super(client);
  }
  async admin(id: string) {
    const actor = await this.client.user.findUnique({
      where: { id },
      select: { role: true, status: true },
    });
    if (actor?.role !== 'ADMIN' || actor.status !== 'ACTIVE')
      throw new ForbiddenException();
  }
  async target(target: EnrichmentTargetDto) {
    const topic = await this.client.topic.findUnique({
      where: { id: target.topicId },
    });
    const entry = await this.entryForLookup(target.entryId);
    if (!topic || !entry) throw new NotFoundException();
    const senses = entry.senses.filter((s) =>
      s.topics.some((link) => link.topicId === topic.id),
    );
    if (
      !senses.length ||
      (target.senseId && !senses.some((s) => s.id === target.senseId))
    )
      throw new NotFoundException();
    return {
      topic,
      entry,
      senseIds: senses.map((s) => s.id),
      targetHash: hash({ topic, entry }),
    };
  }
  private entryForLookup(entryId: string) {
    return this.client.vocabularyEntry.findUnique({
      where: { id: entryId },
      include: {
        senses: {
          orderBy: { id: 'asc' },
          include: {
            topics: { orderBy: { topicId: 'asc' }, include: { topic: true } },
          },
        },
      },
    });
  }
  async lookupTarget(target: EnrichmentEntryTargetDto) {
    const entry = await this.entryForLookup(target.entryId);
    if (
      !entry ||
      (target.senseId && !entry.senses.some((s) => s.id === target.senseId))
    )
      throw new NotFoundException();
    return {
      topic: null,
      entry,
      senseIds: entry.senses.map((s) => s.id),
      targetHash: hash({ topic: null, entry }),
    };
  }
  async suggestion(ownerId: string, id: string) {
    const row = await this.client.enrichmentSuggestion.findUnique({
      where: { id },
      include: { decisions: { orderBy: { createdAt: 'asc' } } },
    });
    if (!row || row.ownerId !== ownerId) throw new NotFoundException();
    return row;
  }
  existing(ownerId: string, requestKey: string) {
    return this.client.enrichmentSuggestion.findUnique({
      where: { ownerId_requestKey: { ownerId, requestKey } },
    });
  }
  create(data: Prisma.EnrichmentSuggestionUncheckedCreateInput) {
    return this.client.enrichmentSuggestion.create({ data });
  }
  update(id: string, data: Prisma.EnrichmentSuggestionUpdateInput) {
    return this.client.enrichmentSuggestion.update({ where: { id }, data });
  }
  receipt(suggestionId: string, key: string) {
    return this.client.enrichmentDecision.findUnique({
      where: { suggestionId_key: { suggestionId, key } },
    });
  }
  decision(data: Prisma.EnrichmentDecisionUncheckedCreateInput) {
    return this.client.enrichmentDecision.create({ data });
  }
  latest(ownerId: string, target: EnrichmentTargetDto) {
    return this.client.enrichmentSuggestion.findFirst({
      where: {
        ownerId,
        topicId: target.topicId,
        entryId: target.entryId,
        ...(target.senseId ? { senseId: target.senseId } : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      select: { id: true, status: true, revision: true },
    });
  }
}

@Injectable()
export class EnrichmentRepository {
  constructor(private readonly prisma: PrismaService) {}
  async transaction<T>(
    run: (unit: EnrichmentUnitOfWork) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.prisma.client.$transaction(
          (tx) => run(new EnrichmentUnitOfWork(tx)),
          { isolationLevel: 'Serializable', maxWait: 5000, timeout: 10000 },
        );
      } catch (error) {
        const code =
          typeof error === 'object' && error !== null && 'code' in error
            ? error.code
            : undefined;
        // Serializable retries also resolve a racing idempotency insert by reading its durable receipt.
        if ((code === 'P2034' || code === 'P2002') && attempt < 2) continue;
        if (code === 'P2034' || code === 'P2002')
          throw new EnrichmentException('REVISION_CONFLICT');
        throw error;
      }
    }
    throw new EnrichmentException('REVISION_CONFLICT');
  }
}
