import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { conflict, ContentConflictException } from '../admin/content-errors';
import { ResponsePayload } from '../common/http/api-response';
import type { PaginationDto } from '../content/content.dto';
import type { ContentImportRow, Prisma } from '../generated/prisma/client';
import type {
  CommitImportDto,
  ImportDecisionDto,
  ImportTargetDto,
  PreviewImportDto,
  RetryImportDto,
} from './import.dto';
import {
  assertDecision,
  decode,
  inspectRows,
  json,
  needed,
  RowFailure,
  summary,
  targetView,
  writeRow,
} from './import.engine';
import {
  ImportRepository,
  databaseCode,
  type ImportUnitOfWork,
  importInclude,
} from './import.repository';
import { parseImport } from './import.parser';
import { diagnostic, type Diagnostic } from './import.types';

type Batch = Prisma.ContentImportBatchGetPayload<{
  include: typeof importInclude;
}>;
const hash = (input: unknown) =>
  createHash('sha256')
    .update(
      JSON.stringify(input, (_key, value: unknown): unknown => {
        if (!value || typeof value !== 'object' || Array.isArray(value))
          return value;
        const record = value as Record<string, unknown>;
        return Object.fromEntries(
          Object.keys(record)
            .sort()
            .map((key) => [key, record[key]]),
        );
      }),
    )
    .digest('hex');
const id = () => randomBytes(12).toString('hex');
const leaseUntil = () => new Date(Date.now() + 60000);
const completed = (row: ContentImportRow) =>
  ['COMMITTED_DRAFT', 'REUSED', 'SKIPPED'].includes(row.status);

export function batchView(batch: Batch) {
  const counts: Record<string, number> = {};
  for (const row of batch.rows)
    counts[row.status] = (counts[row.status] ?? 0) + 1;
  return {
    batchId: batch.id,
    status: batch.status,
    phase: batch.revision === 1 ? 'VALIDATE' : 'COMMIT',
    revision: batch.revision,
    previewHash: batch.previewHash,
    policyVersion: batch.policyVersion,
    counts: { totalRows: batch.rows.length, ...counts },
    progress: {
      selectedRows: batch.rows.filter(
        (row) =>
          row.decision &&
          decode<ImportDecisionDto>(row.decision).action !== 'SKIP',
      ).length,
      settledRows: batch.rows.filter((row) =>
        ['COMMITTED_DRAFT', 'REUSED', 'FAILED'].includes(row.status),
      ).length,
    },
    topicId: batch.topicId,
    mediaStatus: 'NOT_REQUESTED',
    allowedActions: ['NEEDS_REVIEW', 'PREVIEW_READY'].includes(batch.status)
      ? ['COMMIT']
      : batch.status !== 'RUNNING' &&
          batch.rows.some(
            (row) =>
              row.status === 'FAILED' && row.retryable && row.attempts < 3,
          )
        ? ['RETRY']
        : [],
    createdAt: batch.createdAt.toISOString(),
    updatedAt: batch.updatedAt.toISOString(),
  };
}

@Injectable()
export class ImportService {
  constructor(private readonly repository: ImportRepository) {}

  private async prepare(input: PreviewImportDto) {
    const parsed = parseImport(input.input);
    return this.repository.read(async (unit) => {
      const target = await targetView(unit, input.target);
      const rows = await inspectRows(unit, parsed, target.cefrLevel);
      const inputHash = hash(input);
      const previewHash = hash({
        inputHash,
        target,
        rows,
        policyVersion: 'text-import-v1',
      });
      return {
        inputHash,
        previewHash,
        policyVersion: 'text-import-v1',
        summary: summary(rows),
        rows,
        status: rows.some((row) => row.status !== 'READY')
          ? ('NEEDS_REVIEW' as const)
          : ('PREVIEW_READY' as const),
      };
    });
  }
  async preview(input: PreviewImportDto) {
    const preview = await this.prepare(input);
    return {
      ...preview,
      rows: preview.rows.slice(0, 50),
      truncated: preview.rows.length > 50,
    };
  }
  async create(actor: string, key: string, input: PreviewImportDto) {
    // Look up durable receipt before DB-dependent preview: replay survives later topic edits.
    const replay = await this.repository.read((unit) =>
      unit.created(actor, key),
    );
    if (replay) {
      if (replay.inputHash !== hash(input))
        conflict(
          'Idempotency-Key',
          'IDEMPOTENCY_CONFLICT',
          'The key has already been used with different input.',
        );
      return replay.createResponse;
    }
    const preview = await this.prepare(input);
    return this.repository.transaction(async (unit) => {
      await unit.actor(actor);
      const existing = await unit.created(actor, key);
      if (existing) {
        if (existing.inputHash !== preview.inputHash)
          conflict(
            'Idempotency-Key',
            'IDEMPOTENCY_CONFLICT',
            'The key has already been used with different input.',
          );
        return existing.createResponse;
      }
      const batchId = id();
      const rows = preview.rows.map((row) => ({ ...row, id: id() }));
      const response = {
        batchId,
        revision: 1,
        ...preview,
        rows: rows.slice(0, 50),
        truncated: rows.length > 50,
        statusUrl: `/api/v1/admin/content-imports/${batchId}`,
      };
      await unit.createBatch({
        id: batchId,
        ownerId: actor,
        createKey: key,
        inputHash: preview.inputHash,
        previewHash: preview.previewHash,
        status: preview.status,
        target: json(input.target),
        sourceDeclaration: json(input.sourceDeclaration),
        createResponse: json(response),
        topicId: input.target.topicId,
      });
      await unit.createRows(
        rows.map((row) => ({
          id: row.id,
          batchId,
          rowNumber: row.rowNumber,
          clientRowId: row.clientRowId,
          candidate: json(row.candidate),
          diagnostics: json(row.diagnostics),
          status: row.status,
        })),
      );
      await unit.audit(
        actor,
        'content.import.create',
        'ContentImportBatch',
        batchId,
        { totalRows: rows.length },
      );
      return json(response);
    });
  }
  async get(actor: string, batchId: string) {
    return this.repository.read(async (unit) =>
      batchView(needed(await unit.batch(batchId, actor))),
    );
  }
  async rows(actor: string, batchId: string, query: PaginationDto) {
    return this.repository.read(async (unit) => {
      const batch = needed(await unit.batch(batchId, actor));
      const start = (query.page - 1) * query.limit;
      return new ResponsePayload(
        batch.rows.slice(start, start + query.limit).map((row) => ({
          id: row.id,
          clientRowId: row.clientRowId,
          rowNumber: row.rowNumber,
          revision: batch.revision,
          status: row.status,
          candidate: row.candidate,
          diagnostics: row.diagnostics,
          decision: row.decision,
          result: row.result,
          attempts: row.attempts,
          retryable: row.retryable,
        })),
        {
          page: query.page,
          limit: query.limit,
          total: batch.rows.length,
          totalPages: Math.ceil(batch.rows.length / query.limit),
        },
      );
    });
  }
  commit(actor: string, batchId: string, key: string, input: CommitImportDto) {
    return this.execute(actor, batchId, 'COMMIT', key, input);
  }
  retry(actor: string, batchId: string, key: string, input: RetryImportDto) {
    return this.execute(actor, batchId, 'RETRY', key, input);
  }

  private async execute(
    actor: string,
    batchId: string,
    operation: 'COMMIT' | 'RETRY',
    key: string,
    input: CommitImportDto | RetryImportDto,
  ) {
    const token = randomUUID(),
      requestHash = hash(input);
    const receipt = await this.repository.transaction(async (unit) => {
      await unit.actor(actor);
      const batch = needed(await unit.batch(batchId, actor));
      const action = await unit.action(batchId, operation, key);
      if (action) {
        if (action.requestHash !== requestHash)
          conflict(
            'Idempotency-Key',
            'IDEMPOTENCY_CONFLICT',
            'The key has already been used with different input.',
          );
        if (action.response) return { response: action.response };
        if (action.leaseUntil.getTime() > Date.now())
          conflict(
            'batch',
            'ACTION_RUNNING',
            'This action is running; poll status and retry the same key after lease expiry if interrupted.',
          );
        await unit.updateAction(action.id, {
          leaseToken: token,
          leaseUntil: leaseUntil(),
        });
        return { response: null };
      }
      if (batch.revision !== input.expectedRevision)
        conflict(
          'expectedRevision',
          'REVISION_CONFLICT',
          'Reload the batch revision.',
        );
      if (batch.status === 'RUNNING')
        conflict(
          'batch',
          'ACTION_RUNNING',
          'Resume the unfinished action with its original key.',
        );
      if (operation === 'COMMIT')
        await this.freeze(unit, batch, input as CommitImportDto);
      else await this.scheduleRetry(unit, batch, input as RetryImportDto);
      await unit.updateBatch(batchId, {
        status: 'RUNNING',
        revision: { increment: 1 },
      });
      await unit.createAction({
        batchId,
        operation,
        key,
        requestHash,
        request: json(input),
        leaseToken: token,
        leaseUntil: leaseUntil(),
      });
      return { response: null };
    });
    if (receipt.response) return receipt.response;
    return this.drive(actor, batchId, operation, key, token);
  }

  private async freeze(
    unit: ImportUnitOfWork,
    batch: Batch,
    input: CommitImportDto,
  ) {
    if (!['NEEDS_REVIEW', 'PREVIEW_READY'].includes(batch.status))
      conflict('batch', 'INVALID_BATCH_STATE', 'This batch is already frozen.');
    if (batch.previewHash !== input.previewHash)
      conflict(
        'previewHash',
        'PREVIEW_STALE',
        'Use the stored preview hash of this batch.',
      );
    if (!input.decisions.some((decision) => decision.action !== 'SKIP'))
      conflict(
        'decisions',
        'EMPTY_SELECTION',
        'Select at least one row to create or reuse.',
      );
    const target = decode<ImportTargetDto>(batch.target);
    const view = await targetView(unit, target);
    for (const decision of input.decisions) {
      const row = batch.rows.find((item) => item.id === decision.rowId);
      if (!row) throw new NotFoundException();
      try {
        assertDecision(row, decision);
      } catch (error) {
        if (error instanceof RowFailure)
          conflict(
            `rows.${row.rowNumber}.decision`,
            error.diagnostic.code,
            error.diagnostic.message,
          );
        throw error;
      }
    }
    let topicId = view.topicId;
    if (!topicId) {
      const topic = await unit.createTopic({
        ...target.newTopic!,
        status: 'DRAFT',
      });
      topicId = topic.id;
      await unit.audit(
        batch.ownerId,
        'content.import.topic.create',
        'Topic',
        topicId,
        { batchId: batch.id },
      );
      await unit.updateBatch(batch.id, { topicId });
    }
    await unit.skipRows(batch.id);
    for (const decision of input.decisions) {
      await unit.updateRow(decision.rowId, {
        status: decision.action === 'SKIP' ? 'SKIPPED' : 'QUEUED',
        decision: json(decision),
      });
    }
  }
  private async scheduleRetry(
    unit: ImportUnitOfWork,
    batch: Batch,
    input: RetryImportDto,
  ) {
    if (!['FAILED', 'PARTIAL_FAILED', 'SUCCEEDED'].includes(batch.status))
      conflict(
        'batch',
        'INVALID_BATCH_STATE',
        'Retry requires a completed commit action.',
      );
    for (const rowId of input.rowIds) {
      const row = batch.rows.find((item) => item.id === rowId);
      if (!row) throw new NotFoundException();
      if (completed(row)) continue;
      if (row.status !== 'FAILED' || !row.retryable || row.attempts >= 3)
        conflict(
          'rowIds',
          'ROW_NOT_RETRYABLE',
          'Only transient failed rows with fewer than three attempts can be retried.',
        );
      await unit.updateRow(row.id, { status: 'QUEUED' });
    }
  }

  private async locked(
    unit: ImportUnitOfWork,
    actor: string,
    batchId: string,
    operation: string,
    key: string,
    token: string,
  ) {
    await unit.actor(actor);
    const batch = needed(await unit.batch(batchId, actor));
    const action = needed(await unit.action(batchId, operation, key));
    if (action.leaseToken !== token || action.response)
      conflict(
        'batch',
        'ACTION_SUPERSEDED',
        'Another execution owns this action.',
      );
    // Renew within every row transaction; fencing and results commit atomically.
    await unit.updateAction(action.id, { leaseUntil: leaseUntil() });
    return { batch, action };
  }
  private async drive(
    actor: string,
    batchId: string,
    operation: string,
    key: string,
    token: string,
  ) {
    const initial = await this.repository.read(async (unit) =>
      needed(await unit.batch(batchId, actor)),
    );
    for (const pending of initial.rows.filter(
      (row) => row.status === 'QUEUED',
    )) {
      try {
        await this.repository.transaction(async (unit) => {
          const { batch } = await this.locked(
            unit,
            actor,
            batchId,
            operation,
            key,
            token,
          );
          const row = needed(
            batch.rows.find((item) => item.id === pending.id) ?? null,
          );
          if (completed(row)) return;
          await writeRow(
            unit,
            actor,
            batchId,
            needed(batch.topicId),
            row,
            decode<ImportDecisionDto>(row.decision),
            batch.rows,
          );
        });
      } catch (error) {
        // Authorization/fencing failures stop execution, leaving the same action resumable.
        if (
          error instanceof ForbiddenException ||
          error instanceof ContentConflictException
        )
          throw error;
        const transient = [
          'P1001',
          'P1002',
          'P1008',
          'P1017',
          'P2024',
          'P2034',
        ].includes(databaseCode(error) ?? '');
        const failure =
          error instanceof RowFailure
            ? error.diagnostic
            : diagnostic(
                'row',
                transient
                  ? 'DATABASE_UNAVAILABLE'
                  : databaseCode(error) === 'P2002'
                    ? 'ROW_CONFLICT'
                    : 'ROW_COMMIT_FAILED',
                transient
                  ? 'Temporary database failure; retry this row.'
                  : 'The row could not be committed; review it in a new batch.',
                'ERROR',
                'COMMIT',
                transient,
              );
        await this.repository.transaction(async (unit) => {
          const { batch } = await this.locked(
            unit,
            actor,
            batchId,
            operation,
            key,
            token,
          );
          const row = needed(
            batch.rows.find((item) => item.id === pending.id) ?? null,
          );
          if (completed(row)) return;
          const diagnostics = decode<Diagnostic[]>(row.diagnostics).filter(
            (item) => item.stage !== 'COMMIT',
          );
          await unit.updateRow(row.id, {
            status: 'FAILED',
            attempts: { increment: 1 },
            retryable: transient && row.attempts < 2,
            diagnostics: json([...diagnostics, failure]),
          });
        });
      }
    }
    return this.repository.transaction(async (unit) => {
      const { batch, action } = await this.locked(
        unit,
        actor,
        batchId,
        operation,
        key,
        token,
      );
      const success = batch.rows.some((row) =>
        ['COMMITTED_DRAFT', 'REUSED'].includes(row.status),
      );
      const failure = batch.rows.some((row) => row.status === 'FAILED');
      const status = failure
        ? success
          ? ('PARTIAL_FAILED' as const)
          : ('FAILED' as const)
        : ('SUCCEEDED' as const);
      const updated = await unit.updateBatch(batchId, { status });
      const view = batchView({ ...batch, ...updated });
      const response = json({
        ...view,
        rows: batch.rows
          .filter((row) => row.decision)
          .map((row) => ({
            id: row.id,
            rowNumber: row.rowNumber,
            status: row.status,
            diagnostics: row.diagnostics,
            result: row.result,
            retryable: row.retryable,
          })),
      });
      await unit.updateAction(action.id, { response });
      await unit.audit(
        actor,
        'content.import.complete',
        'ContentImportBatch',
        batchId,
        { status, operation, counts: json(view.counts) },
      );
      return response;
    });
  }
}
