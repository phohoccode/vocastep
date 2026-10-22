import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { BatchQueryDto, BatchType } from './batch.dto';

export interface BatchRecord {
  id: string;
  type: BatchType;
  ownerId: string;
  source: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  topicId: string | null;
  entryId: string | null;
  senseId: string | null;
  mediaId: string | null;
  errorCode: string | null;
  revision: number | null;
  expiresAt: Date | null;
}
export interface ImportCounts {
  batchId: string;
  total: bigint;
  succeeded: bigint;
  failed: bigint;
  skipped: bigint;
  warnings: bigint;
  retryable: bigint;
}

@Injectable()
export class BatchRepository {
  constructor(private readonly prisma: PrismaService) {}
  async list(
    ownerId: string,
    query: BatchQueryDto,
    identity?: { type: BatchType; id: string },
  ) {
    // Projection over the three existing ledgers; never stores a second pipeline.
    // Ownership is applied in EACH union branch before any projection/count.
    const ledger = Prisma.sql`
      SELECT id, 'IMPORT' AS type, ownerId,
        COALESCE(JSON_UNQUOTE(JSON_EXTRACT(sourceDeclaration, '$.provider')), 'SELF_AUTHORED') AS source,
        status, createdAt, updatedAt, topicId, NULL AS entryId, NULL AS senseId,
        NULL AS mediaId, NULL AS errorCode, revision, NULL AS expiresAt
      FROM ContentImportBatch WHERE ownerId = ${ownerId}
      UNION ALL
      SELECT id, 'ENRICHMENT', ownerId, provider, status, createdAt, updatedAt,
        topicId, entryId, senseId, NULL, failureCode, revision, expiresAt
      FROM EnrichmentSuggestion WHERE ownerId = ${ownerId}
      UNION ALL
      SELECT id, 'MEDIA', ownerId, kind,
        CASE WHEN status = 'RUNNING' AND expiresAt <= ${new Date()} THEN 'UNKNOWN' ELSE status END,
        createdAt, updatedAt, NULL, JSON_UNQUOTE(JSON_EXTRACT(input, '$.entryId')),
        JSON_UNQUOTE(JSON_EXTRACT(input, '$.senseId')), mediaId, errorCode, NULL, expiresAt
      FROM MediaEnrichmentOperation WHERE ownerId = ${ownerId}`;
    const conditions = [Prisma.sql`1=1`];
    if (query.type) conditions.push(Prisma.sql`type = ${query.type}`);
    if (query.status) conditions.push(Prisma.sql`status = ${query.status}`);
    if (query.from)
      conditions.push(Prisma.sql`createdAt >= ${new Date(query.from)}`);
    if (query.to)
      conditions.push(Prisma.sql`createdAt < ${new Date(query.to)}`);
    if (identity)
      conditions.push(
        Prisma.sql`type = ${identity.type} AND id = ${identity.id}`,
      );
    // LOCATE is a parameterized literal substring, not LIKE wildcard syntax.
    if (query.search)
      conditions.push(Prisma.sql`(LOCATE(${query.search}, id) > 0
      OR LOCATE(${query.search}, source) > 0 OR LOCATE(${query.search}, COALESCE(topicId, '')) > 0
      OR LOCATE(${query.search}, COALESCE(entryId, '')) > 0 OR LOCATE(${query.search}, COALESCE(mediaId, '')) > 0)`);
    const where = Prisma.join(conditions, ' AND ');
    const sort =
      query.sort === 'updatedAt'
        ? Prisma.sql`updatedAt`
        : Prisma.sql`createdAt`;
    const order = query.order === 'asc' ? Prisma.sql`ASC` : Prisma.sql`DESC`;
    return this.prisma.client.$transaction(
      async (tx) => {
        const totals = await tx.$queryRaw<{ total: bigint }[]>(Prisma.sql`
        SELECT COUNT(*) AS total FROM (${ledger}) AS ledger WHERE ${where}`);
        const records = await tx.$queryRaw<BatchRecord[]>(Prisma.sql`
        SELECT * FROM (${ledger}) AS ledger WHERE ${where}
        ORDER BY ${sort} ${order}, type ASC, id ASC
        LIMIT ${query.limit} OFFSET ${(query.page - 1) * query.limit}`);
        const imports = records
          .filter((row) => row.type === 'IMPORT')
          .map((row) => row.id);
        const counts = imports.length
          ? await tx.$queryRaw<ImportCounts[]>(Prisma.sql`
        SELECT batchId, COUNT(*) AS total,
          SUM(status IN ('COMMITTED_DRAFT','REUSED')) AS succeeded,
          SUM(status IN ('FAILED','INVALID')) AS failed,
          SUM(status = 'SKIPPED') AS skipped,
          SUM(JSON_CONTAINS(diagnostics, '{"severity":"WARNING"}')) AS warnings,
          SUM(status = 'FAILED' AND retryable = TRUE AND attempts < 3) AS retryable
        FROM ContentImportRow WHERE batchId IN (${Prisma.join(imports)}) GROUP BY batchId`)
          : [];
        return { records, total: Number(totals[0].total), counts };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
}
