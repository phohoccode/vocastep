import { NotFoundException } from '@nestjs/common';
import { canonicalHeadword } from '../admin/admin.service';
import { conflict, invalid } from '../admin/content-errors';
import type { ContentImportRow, Prisma } from '../generated/prisma/client';
import type { ImportDecisionDto, ImportTargetDto } from './import.dto';
import type { ImportUnitOfWork } from './import.repository';
import {
  collisionKey,
  diagnostic,
  type Candidate,
  type Diagnostic,
  type ParsedRow,
  type ValidCandidate,
} from './import.types';
import { parseImport } from './import.parser';

/** Only JSON created by this module is decoded here; transport is parsed separately. */
export const decode = <T>(value: Prisma.JsonValue | Prisma.InputJsonValue): T =>
  value as unknown as T;
export const json = (value: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
export const needed = <T>(value: T | null): T => {
  if (!value) throw new NotFoundException();
  return value;
};

export async function targetView(
  unit: ImportUnitOfWork,
  target: ImportTargetDto,
) {
  if (Boolean(target.topicId) === Boolean(target.newTopic))
    invalid(
      'target',
      'INVALID_TARGET',
      'Provide exactly an existing topic ID or new topic metadata.',
    );
  if (target.topicId) {
    const topic = needed(await unit.topic(target.topicId));
    if (topic.status !== 'DRAFT')
      conflict('target', 'TOPIC_NOT_DRAFT', 'Import requires a DRAFT topic.');
    return {
      cefrLevel: topic.cefrLevel,
      count: topic.vocabulary.length,
      topicId: topic.id,
    };
  }
  const topic = target.newTopic!;
  if (await unit.topicBySlug(topic.slug))
    conflict(
      'target.newTopic.slug',
      'TOPIC_SLUG_EXISTS',
      'Choose an unused topic slug.',
    );
  return { cefrLevel: topic.cefrLevel, count: 0, topicId: null };
}

export async function inspectRows(
  unit: ImportUnitOfWork,
  rows: ParsedRow[],
  level: string,
) {
  const headwords = [
    ...new Set(
      rows.flatMap((row) =>
        row.candidate.headword
          ? [canonicalHeadword(row.candidate.headword)]
          : [],
      ),
    ),
  ];
  const entries = await unit.entriesByHeadwords(headwords);
  const pronunciations = new Map<string, string>();
  const output = [];
  for (const row of rows) {
    const diagnostics = [...row.diagnostics];
    const headword = row.candidate.headword;
    if (row.candidate.cefrLevel && row.candidate.cefrLevel !== level)
      diagnostics.push(
        diagnostic(
          'cefrLevel',
          'CEFR_MISMATCH',
          'The sense level must match the target topic.',
        ),
      );
    let existing: { entryId: string; senseIds: string[] } | null = null;
    if (headword) {
      const lookup = canonicalHeadword(headword);
      const entry = entries.get(lookup);
      if (entry) {
        const senses = entry.senses.filter(
          (sense) =>
            sense.cefrLevel === row.candidate.cefrLevel &&
            collisionKey(sense.meaningVi) ===
              collisionKey(row.candidate.meaningVi ?? ''),
        );
        existing = {
          entryId: entry.id,
          senseIds: senses.map((sense) => sense.id),
        };
        diagnostics.push(
          diagnostic(
            'headword',
            senses.length ? 'SENSE_EXISTS' : 'ENTRY_EXISTS',
            'Existing content requires an explicit CREATE with entryId, REUSE or SKIP decision.',
            'WARNING',
          ),
        );
        if (entry.status === 'ARCHIVED')
          diagnostics.push(
            diagnostic(
              'headword',
              'ARCHIVED_ENTRY',
              'Archived entries cannot receive imported content.',
            ),
          );
        if (row.candidate.ipa && row.candidate.ipa !== (entry.ipa ?? ''))
          diagnostics.push(
            diagnostic(
              'ipa',
              'IPA_CONFLICT',
              'Existing pronunciation differs; import cannot overwrite it.',
            ),
          );
      }
      if (row.candidate.ipa) {
        const identity = collisionKey(headword),
          previous = pronunciations.get(identity);
        if (previous && previous !== row.candidate.ipa)
          diagnostics.push(
            diagnostic(
              'ipa',
              'IPA_CONFLICT',
              'Rows for the same headword have conflicting pronunciations.',
            ),
          );
        pronunciations.set(identity, row.candidate.ipa);
      }
    }
    diagnostics.push(
      diagnostic(
        'media',
        'MEDIA_MISSING',
        'Text import does not create images or audio; editorial publication checks still apply.',
        'WARNING',
      ),
    );
    const status = diagnostics.some((item) => item.severity === 'ERROR')
      ? ('INVALID' as const)
      : existing
        ? ('NEEDS_REVIEW' as const)
        : ('READY' as const);
    output.push({ ...row, diagnostics, existing, status });
  }
  return output;
}
export function summary(rows: { diagnostics: Diagnostic[] }[]) {
  return {
    total: rows.length,
    valid: rows.filter(
      (row) => !row.diagnostics.some((item) => item.severity === 'ERROR'),
    ).length,
    warnings: rows.filter((row) =>
      row.diagnostics.some((item) => item.severity === 'WARNING'),
    ).length,
    invalid: rows.filter((row) =>
      row.diagnostics.some((item) => item.severity === 'ERROR'),
    ).length,
    duplicates: rows.filter((row) =>
      row.diagnostics.some((item) =>
        ['DUPLICATE_IN_FILE', 'SENSE_EXISTS', 'ENTRY_EXISTS'].includes(
          item.code,
        ),
      ),
    ).length,
  };
}

export class RowFailure extends Error {
  constructor(readonly diagnostic: Diagnostic) {
    super(diagnostic.code);
  }
}
export function rowFail(field: string, code: string, message: string): never {
  throw new RowFailure(diagnostic(field, code, message, 'ERROR', 'COMMIT'));
}
export function assertDecision(
  row: ContentImportRow,
  decision: ImportDecisionDto,
) {
  if (decision.action === 'SKIP') return;
  // Reparse the frozen candidate rather than trusting a submitted preview or validation flag.
  const parsed = parseImport({
    format: 'JSON',
    rows: [decode<Candidate>(row.candidate)],
  })[0];
  const errors = [
    ...decode<Diagnostic[]>(row.diagnostics),
    ...parsed.diagnostics,
  ].filter((item) => item.severity === 'ERROR' && item.stage === 'VALIDATE');
  if (errors.length)
    rowFail(errors[0].field, errors[0].code, errors[0].message);
  const candidate = parsed.candidate as ValidCandidate;
  if (
    !decision.confirmSourceRights ||
    !decision.confirmCefr ||
    Object.keys(candidate).some(
      (field) => !decision.confirmedFields?.includes(field),
    )
  )
    rowFail(
      'decision',
      'CONFIRMATION_REQUIRED',
      'Confirm source rights, CEFR and every supplied content field.',
    );
  if (
    (decision.action === 'CREATE' && decision.senseId) ||
    (decision.action === 'REUSE' && (!decision.entryId || !decision.senseId))
  )
    rowFail(
      'decision',
      'INVALID_DECISION',
      'CREATE cannot specify senseId; REUSE requires entryId and senseId.',
    );
}

/** Runs within one short serializable transaction with row result and audit. */
export async function writeRow(
  unit: ImportUnitOfWork,
  actor: string,
  batchId: string,
  topicId: string,
  row: ContentImportRow,
  decision: ImportDecisionDto,
  batchRows: ContentImportRow[],
) {
  assertDecision(row, decision);
  const candidate = decode<ValidCandidate>(row.candidate);
  const topic = needed(await unit.topic(topicId));
  if (topic.status !== 'DRAFT')
    rowFail('target', 'TOPIC_NOT_DRAFT', 'Target topic must remain DRAFT.');
  if (topic.cefrLevel !== candidate.cefrLevel)
    rowFail(
      'cefrLevel',
      'CEFR_MISMATCH',
      'Sense and topic levels must still match.',
    );
  let entry = await unit.entryByHeadword(canonicalHeadword(candidate.headword));
  if (entry) {
    const createdInBatch = batchRows.some(
      (item) =>
        item.status === 'COMMITTED_DRAFT' &&
        decode<{ entryId?: string; entryCreated?: boolean }>(item.result)
          ?.entryCreated &&
        decode<{ entryId?: string }>(item.result).entryId === entry?.id,
    );
    if (
      (decision.entryId !== entry.id &&
        !(
          decision.action === 'CREATE' &&
          !decision.entryId &&
          createdInBatch
        )) ||
      entry.status === 'ARCHIVED'
    )
      rowFail(
        'headword',
        'ROW_CONFLICT',
        'Confirm the current existing entry explicitly; archived entries cannot be used.',
      );
    if (
      candidate.headword.toLowerCase() !== entry.normalizedHeadword ||
      (candidate.ipa && candidate.ipa !== entry.ipa)
    )
      rowFail(
        'headword',
        'ENTRY_CONFLICT',
        'Existing spelling or pronunciation differs; no overwrite is allowed.',
      );
  } else if (decision.entryId || decision.action === 'REUSE')
    rowFail(
      'entryId',
      'ROW_CONFLICT',
      'The confirmed entry no longer matches this headword.',
    );
  const entryCreated = !entry;
  if (!entry)
    entry = {
      ...(await unit.createEntry({
        headword: candidate.headword,
        normalizedHeadword: canonicalHeadword(candidate.headword),
        ipa: candidate.ipa,
        status: 'DRAFT',
      })),
      senses: [],
    };
  let sense = await unit.senseByIdentity(
    entry.id,
    candidate.cefrLevel,
    candidate.meaningVi,
  );
  if (decision.action === 'REUSE') {
    if (!sense || sense.id !== decision.senseId || sense.status === 'ARCHIVED')
      rowFail(
        'senseId',
        'ROW_CONFLICT',
        'The selected sense must match the confirmed entry, level and meaning.',
      );
    for (const field of [
      'meaningVi',
      'partOfSpeech',
      'definitionEn',
      'exampleSentence',
      'exampleTranslationVi',
    ] as const)
      if (
        candidate[field] !== undefined &&
        candidate[field] !== (sense[field] ?? '')
      )
        rowFail(
          field,
          'SENSE_CONFLICT',
          'Existing sense content differs; no overwrite is allowed.',
        );
  } else {
    if (sense)
      rowFail(
        'meaningVi',
        'SENSE_EXISTS',
        'This sense already exists; select explicit REUSE or SKIP in a new batch.',
      );
    const { headword: _headword, ipa: _ipa, ...fields } = candidate;
    void _headword;
    void _ipa;
    sense = await unit.createSense({
      ...fields,
      entry: { connect: { id: entry.id } },
      status: 'DRAFT',
    });
  }
  const associationCreated = !topic.vocabulary.some(
    (item) => item.vocabularySenseId === sense.id,
  );
  if (associationCreated) {
    if (topic.vocabulary.length >= 100)
      rowFail(
        'target',
        'TOPIC_CAPACITY_EXCEEDED',
        'A topic supports at most 100 senses.',
      );
    const displayOrder =
      Math.max(-1, ...topic.vocabulary.map((item) => item.displayOrder)) + 1;
    if (displayOrder > 100000)
      rowFail(
        'target',
        'DISPLAY_ORDER_LIMIT',
        'Reorder the target topic before importing.',
      );
    await unit.addAssociation({
      topic: { connect: { id: topicId } },
      vocabularySense: { connect: { id: sense.id } },
      displayOrder,
    });
  }
  const result = {
    entryId: entry.id,
    senseId: sense.id,
    topicId,
    associationCreated,
    entryCreated,
  };
  await unit.updateRow(row.id, {
    status: decision.action === 'REUSE' ? 'REUSED' : 'COMMITTED_DRAFT',
    result: json(result),
    retryable: false,
    attempts: { increment: 1 },
    diagnostics: json(
      decode<Diagnostic[]>(row.diagnostics).filter(
        (item) => item.stage !== 'COMMIT',
      ),
    ),
  });
  await unit.audit(
    actor,
    'content.import.row.commit',
    'ContentImportBatch',
    batchId,
    { rowId: row.id, ...result },
  );
  return result;
}
