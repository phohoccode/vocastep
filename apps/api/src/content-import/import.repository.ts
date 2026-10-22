import { ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AdminUnitOfWork } from '../admin/admin.repository';
import { NotFoundException } from '@nestjs/common';
import type { ImportRowsQueryDto } from './import.dto';

export const importInclude = {
  rows: { orderBy: { rowNumber: 'asc' as const } },
};
type ImportEntry = Prisma.VocabularyEntryGetPayload<{
  include: { senses: true };
}>;
export class ImportUnitOfWork extends AdminUnitOfWork {
  constructor(private readonly client: Prisma.TransactionClient) {
    super(client);
  }
  async actor(id: string) {
    const actor = await this.client.user.findUnique({
      where: { id },
      select: { role: true, status: true },
    });
    if (actor?.role !== 'ADMIN' || actor.status !== 'ACTIVE')
      throw new ForbiddenException();
  }
  batch(id: string, ownerId: string) {
    return this.client.contentImportBatch.findFirst({
      where: { id, ownerId },
      include: importInclude,
    });
  }
  created(ownerId: string, createKey: string) {
    return this.client.contentImportBatch.findUnique({
      where: { ownerId_createKey: { ownerId, createKey } },
    });
  }
  createBatch(data: Prisma.ContentImportBatchUncheckedCreateInput) {
    return this.client.contentImportBatch.create({ data });
  }
  updateBatch(id: string, data: Prisma.ContentImportBatchUncheckedUpdateInput) {
    return this.client.contentImportBatch.update({ where: { id }, data });
  }
  createRows(data: Prisma.ContentImportRowCreateManyInput[]) {
    return this.client.contentImportRow.createMany({ data });
  }
  skipRows(batchId: string) {
    return this.client.contentImportRow.updateMany({
      where: { batchId },
      data: { status: 'SKIPPED' },
    });
  }
  updateRow(id: string, data: Prisma.ContentImportRowUpdateInput) {
    return this.client.contentImportRow.update({ where: { id }, data });
  }
  action(batchId: string, operation: string, key: string) {
    return this.client.contentImportAction.findUnique({
      where: { batchId_operation_key: { batchId, operation, key } },
    });
  }
  createAction(data: Prisma.ContentImportActionUncheckedCreateInput) {
    return this.client.contentImportAction.create({ data });
  }
  updateAction(id: string, data: Prisma.ContentImportActionUpdateInput) {
    return this.client.contentImportAction.update({ where: { id }, data });
  }
  entryByHeadword(normalizedHeadword: string) {
    return this.client.vocabularyEntry.findUnique({
      where: { normalizedHeadword },
      include: { senses: true },
    });
  }
  async entriesByHeadwords(
    headwords: string[],
  ): Promise<Map<string, ImportEntry>> {
    const result = new Map<string, ImportEntry>();
    if (!headwords.length) return result;
    if (headwords.length === 1) {
      const entry = await this.entryByHeadword(headwords[0]);
      if (entry) result.set(headwords[0], entry);
      return result;
    }
    // Preserve the reviewed schema's unicode_ci equality (e.g. cafe/café).
    // A JS map keyed only by the stored spelling would miss collation aliases.
    const matches = await this.client.$queryRaw<
      { headword: string; entryId: string }[]
    >(Prisma.sql`
      SELECT requested.headword, entry.id AS entryId
      FROM (${Prisma.join(
        headwords.map((headword) => Prisma.sql`SELECT ${headword} AS headword`),
        ' UNION ALL ',
      )}) AS requested
      JOIN VocabularyEntry AS entry ON entry.normalizedHeadword =
        CONVERT(requested.headword USING utf8mb4) COLLATE utf8mb4_unicode_ci`);
    if (!matches.length) return result;
    const entries = await this.client.vocabularyEntry.findMany({
      where: {
        id: { in: [...new Set(matches.map((match) => match.entryId))] },
      },
      include: { senses: true },
    });
    const byId = new Map(entries.map((entry) => [entry.id, entry]));
    for (const match of matches) {
      const entry = byId.get(match.entryId);
      if (entry) result.set(match.headword, entry);
    }
    return result;
  }
  topicBySlug(slug: string) {
    return this.client.topic.findUnique({ where: { slug } });
  }
  senseByIdentity(
    entryId: string,
    cefrLevel: 'PRE_A1' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2',
    meaningVi: string,
  ) {
    return this.client.vocabularySense.findUnique({
      where: { entryId_cefrLevel_meaningVi: { entryId, cefrLevel, meaningVi } },
    });
  }
}

@Injectable()
export class ImportRepository {
  constructor(private readonly prisma: PrismaService) {}
  rows(actor: string, id: string, query: ImportRowsQueryDto) {
    return this.prisma.client.$transaction(
      async (tx) => {
        const batch = await tx.contentImportBatch.findFirst({
          where: { id, ownerId: actor },
          select: { revision: true },
        });
        if (!batch) throw new NotFoundException();
        const where: Prisma.ContentImportRowWhereInput = {
          batchId: id,
          status: query.status,
          ...(query.retryable !== undefined
            ? { retryable: query.retryable === 'true' }
            : {}),
        };
        const records = await tx.contentImportRow.findMany({
          where,
          orderBy: [{ rowNumber: 'asc' }, { id: 'asc' }],
          skip: (query.page - 1) * query.limit,
          take: query.limit,
        });
        return {
          records,
          revision: batch.revision,
          total: await tx.contentImportRow.count({ where }),
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
  async transaction<T>(
    run: (unit: ImportUnitOfWork) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.prisma.client.$transaction(
          (tx) => run(new ImportUnitOfWork(tx)),
          { isolationLevel: 'Serializable', timeout: 10000, maxWait: 5000 },
        );
      } catch (error) {
        const code = databaseCode(error);
        if (['P2034', 'P2002'].includes(code ?? '') && attempt < 2) continue;
        throw error;
      }
    }
  }
  read<T>(run: (unit: ImportUnitOfWork) => Promise<T>): Promise<T> {
    // Preview is deliberately read-only and never holds a transaction across 1,000 rows.
    return run(new ImportUnitOfWork(this.prisma.client));
  }
}
export const databaseCode = (error: unknown): string | undefined =>
  typeof error === 'object' &&
  error !== null &&
  'code' in error &&
  typeof error.code === 'string'
    ? error.code
    : undefined;
