'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  FolderPlus,
  Info,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Upload,
  UploadCloud,
  XCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@/components/ui/dialog';
import { useAuth } from '@/components/auth-provider';
import {
  PageHeading,
  inputClass,
  primaryButton,
  secondaryButton,
} from '@/components/ui';
import { adminApi } from '@/lib/admin-api';
import { adminImportApi } from '@/lib/admin-import-api';
import { ApiClientError } from '@/lib/api-client';
import type { AdminTopic } from '@/lib/admin-types';
import { CEFR_CODES, type CefrCode } from '@/lib/types';
import { generateSlug, translateAdminError } from '../admin-errors';
import type {
  CommitImportInput,
  ImportActionResult,
  ImportBatchCreatedResult,
  ImportBatchView,
  ImportDecisionInput,
  ImportFormatType,
  ImportPersistedRow,
  ImportPreviewResult,
  ImportPreviewRow,
  ImportTargetType,
  PreviewImportInput,
  RowFilterType,
} from './types';
import { SAMPLE_CSV_TEMPLATE, SAMPLE_JSON_TEMPLATE } from './mock-data';

const MAX_SOURCE_BYTES = 2 * 1024 * 1024; // 2 MiB limit
const MAX_DATA_ROWS = 1000;
const MAX_COMMIT_DECISIONS = 100;
const PAGE_SIZE = 50;
interface PendingImportOperation {
  type: 'CREATE' | 'COMMIT' | 'RETRY';
  batchId?: string;
  idempotencyKey: string;
  createdAt: number;
  expectedRevision?: number;
  previewHash?: string;
  payload: unknown;
  targetSummary?: {
    topicTitle?: string;
    cefrLevel?: string;
    totalRows?: number;
  };
}

let modulePendingOp: PendingImportOperation | null = null;

function savePendingOp(
  op: Omit<PendingImportOperation, 'createdAt'> & { createdAt?: number },
) {
  modulePendingOp = {
    ...op,
    createdAt: op.createdAt ?? (typeof Date !== 'undefined' ? Date.now() : 0),
  };
}

function getPendingOp(): PendingImportOperation | null {
  return modulePendingOp;
}

function clearPendingOp() {
  modulePendingOp = null;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function BulkImportStudio() {
  const { session } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isSubmittingRef = useRef(false);

  // Authenticated API runner
  const callAdmin = useCallback(
    <T,>(operation: (token: string) => Promise<T>) =>
      session.authenticated(operation),
    [session],
  );

  // Available draft topics for target selection
  const [draftTopics, setDraftTopics] = useState<AdminTopic[]>([]);
  const [loadingTopics, setLoadingTopics] = useState(false);

  // Step state: 1 (Config) -> 2 (Preview) -> 3 (Confirm) -> 4 (Results)
  const [activeStep, setActiveStep] = useState<1 | 2 | 3 | 4>(1);

  // Step 1: Input configuration
  const [format, setFormat] = useState<ImportFormatType>('CSV');
  const [targetType, setTargetType] = useState<ImportTargetType>('NEW_TOPIC');
  const [selectedTopicId, setSelectedTopicId] = useState<string>('');

  const [newTopicTitle, setNewTopicTitle] = useState('Từ vựng cơ bản');
  const [newTopicSlug, setNewTopicSlug] = useState('tu-vung-co-ban');
  const [newTopicLevel, setNewTopicLevel] = useState<CefrCode>('A1');
  const [newTopicDesc, setNewTopicDesc] = useState(
    'Chủ đề từ vựng được nhập hàng loạt qua Content Studio.',
  );

  const [provider, setProvider] = useState('VocaStep Editorial Team');
  const [attribution, setAttribution] = useState('');

  const [sourceText, setSourceText] = useState('');
  const [fileName, setFileName] = useState('');
  const [fileSize, setFileSize] = useState(0);
  const [inputError, setInputError] = useState<string | null>(null);

  // Step 2: Preview & Staging
  const [previewData, setPreviewData] = useState<ImportPreviewResult | null>(
    null,
  );
  const [previewError, setPreviewError] = useState<unknown>(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [statusFilter, setStatusFilter] = useState<RowFilterType>('ALL');

  // Staging rows & Pagination state (Handles rows beyond 50)
  const [stagedRows, setStagedRows] = useState<
    (ImportPreviewRow | ImportPersistedRow)[]
  >([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [isLoadingPages, setIsLoadingPages] = useState(false);
  const [stagingError, setStagingError] = useState<unknown>(null);

  // User decisions per row (keyed by rowNumber)
  const [rowDecisions, setRowDecisions] = useState<
    Record<
      number,
      {
        action: 'CREATE' | 'REUSE' | 'SKIP';
        reason?: string;
      }
    >
  >({});

  // Step 3: Commit Confirmation
  const [confirmSourceRights, setConfirmSourceRights] = useState(false);
  const [confirmCefr, setConfirmCefr] = useState(false);
  const [isCommitModalOpen, setIsCommitModalOpen] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [commitError, setCommitError] = useState<unknown>(null);

  // Step 4: Batch Execution Results
  const [batchId, setBatchId] = useState<string | null>(
    () => getPendingOp()?.batchId || null,
  );
  const [createdBatch, setCreatedBatch] =
    useState<ImportBatchCreatedResult | null>(null);
  const [batchView, setBatchView] = useState<ImportBatchView | null>(null);
  const [actionResult, setActionResult] = useState<ImportActionResult | null>(
    null,
  );
  const [retryingRowId, setRetryingRowId] = useState<string | null>(null);
  const [retryError, setRetryError] = useState<unknown>(null);
  const [isRefreshingBatch, setIsRefreshingBatch] = useState(false);

  // Idempotency & Lost Response Recovery state
  const [lostResponseOp, setLostResponseOp] =
    useState<PendingImportOperation | null>(() => getPendingOp());
  const [isReconciling, setIsReconciling] = useState(false);
  const [reconcileMessage, setReconcileMessage] = useState<string | null>(null);

  // Fetch draft topics when selecting existing topic
  const handleSelectExistingTopic = useCallback(() => {
    setTargetType('EXISTING_TOPIC');
    if (draftTopics.length === 0) {
      setLoadingTopics(true);
      callAdmin((token) =>
        adminApi.topics(token, { status: 'DRAFT', limit: 50 }),
      )
        .then((res) => {
          setDraftTopics(res.data);
          if (res.data.length > 0 && !selectedTopicId) {
            setSelectedTopicId(res.data[0].id);
          }
        })
        .catch(() => {
          // Topics load error handled gracefully
        })
        .finally(() => {
          setLoadingTopics(false);
        });
    }
  }, [callAdmin, draftTopics.length, selectedTopicId]);

  // Handle title change & auto-generate slug
  const handleTitleChange = (val: string) => {
    setNewTopicTitle(val);
    setNewTopicSlug(generateSlug(val));
  };

  // Handle file picker selection
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setInputError(null);
    setFileName(file.name);
    setFileSize(file.size);

    if (file.size === 0) {
      setInputError('Tệp rỗng (0 bytes). Vui lòng chọn tệp có nội dung.');
      setSourceText('');
      return;
    }

    if (file.size > MAX_SOURCE_BYTES) {
      setInputError(
        `Kích thước tệp (${formatBytes(file.size)}) vượt quá giới hạn tối đa 2 MiB.`,
      );
      setSourceText('');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = (event.target?.result as string) || '';
      setSourceText(content);
    };
    reader.onerror = () => {
      setInputError('Không thể đọc tệp. Vui lòng thử lại.');
    };
    reader.readAsText(file);
  };

  // Load sample template into textarea
  const handleLoadSample = (sampleType: ImportFormatType) => {
    setInputError(null);
    if (sampleType === 'CSV') {
      setFormat('CSV');
      setSourceText(SAMPLE_CSV_TEMPLATE);
      setFileName('sample-vocabulary.csv');
      setFileSize(SAMPLE_CSV_TEMPLATE.length);
    } else {
      setFormat('JSON');
      setSourceText(SAMPLE_JSON_TEMPLATE);
      setFileName('sample-vocabulary.json');
      setFileSize(SAMPLE_JSON_TEMPLATE.length);
    }
  };

  // Build payload for preview or batch creation
  const buildPreviewPayload = (): PreviewImportInput => {
    let parsedInput: {
      format: ImportFormatType;
      csv?: string;
      rows?: Record<string, unknown>[];
    };

    if (format === 'CSV') {
      parsedInput = {
        format: 'CSV',
        csv: sourceText,
      };
    } else {
      let rows: Record<string, unknown>[] = [];
      try {
        const parsed = JSON.parse(sourceText);
        if (Array.isArray(parsed)) {
          rows = parsed;
        } else if (parsed && Array.isArray(parsed.rows)) {
          rows = parsed.rows;
        } else {
          throw new Error('JSON phải là một mảng các đối tượng từ vựng.');
        }
      } catch (err) {
        throw new ApiClientError(
          400,
          'INVALID_JSON',
          err instanceof Error
            ? err.message
            : 'Cú pháp JSON không hợp lệ. Vui lòng kiểm tra lại.',
        );
      }
      if (rows.length > MAX_DATA_ROWS) {
        throw new ApiClientError(
          413,
          'ROW_LIMIT',
          `Số lượng dòng (${rows.length}) vượt quá giới hạn tối đa ${MAX_DATA_ROWS} dòng dữ liệu.`,
        );
      }
      parsedInput = {
        format: 'JSON',
        rows,
      };
    }

    return {
      schemaVersion: 1,
      input: parsedInput,
      target:
        targetType === 'NEW_TOPIC'
          ? {
              newTopic: {
                title: newTopicTitle.trim(),
                slug: newTopicSlug.trim(),
                description: newTopicDesc.trim(),
                cefrLevel: newTopicLevel,
              },
            }
          : {
              topicId: selectedTopicId,
            },
      sourceDeclaration: {
        kind: 'SELF_AUTHORED',
        provider: provider.trim() || 'VocaStep Editorial Team',
        attribution: attribution.trim() || undefined,
      },
      duplicatePolicy: 'REVIEW',
    };
  };

  // Helper to initialize decisions for a list of rows
  const initializeRowDecisions = (
    rows: (ImportPreviewRow | ImportPersistedRow)[],
  ) => {
    setRowDecisions((prev) => {
      const updated = { ...prev };
      for (const row of rows) {
        if (updated[row.rowNumber]) continue;
        if (row.status === 'INVALID') {
          updated[row.rowNumber] = {
            action: 'SKIP',
            reason: 'Dòng có lỗi xác thực',
          };
        } else if (
          'existing' in row &&
          row.existing &&
          row.existing.senseIds &&
          row.existing.senseIds.length > 0
        ) {
          updated[row.rowNumber] = { action: 'REUSE' };
        } else {
          updated[row.rowNumber] = { action: 'CREATE' };
        }
      }
      return updated;
    });
  };

  // Run Preview Request (POST /admin/content-imports/preview)
  const handleRunPreview = async () => {
    setInputError(null);
    setPreviewError(null);
    setStagingError(null);

    const trimmedSource = sourceText.trim();
    if (!trimmedSource) {
      setInputError('Vui lòng chọn tệp hoặc nhập nội dung dữ liệu nguồn.');
      return;
    }

    if (targetType === 'EXISTING_TOPIC' && !selectedTopicId) {
      setInputError('Vui lòng chọn một chủ đề DRAFT đích.');
      return;
    }

    if (targetType === 'NEW_TOPIC' && (!newTopicTitle || !newTopicSlug)) {
      setInputError('Vui lòng nhập tên và slug cho chủ đề mới.');
      return;
    }

    try {
      setIsPreviewing(true);
      const payload = buildPreviewPayload();
      const res = await callAdmin((token) =>
        adminImportApi.preview(token, payload),
      );
      setPreviewData(res.data);
      setStagedRows(res.data.rows);
      setCurrentPage(1);

      initializeRowDecisions(res.data.rows);
      setActiveStep(2);

      // If source contains > 50 rows, automatically create staging batch and fetch all pages
      if (res.data.summary.total > 50 || res.data.truncated) {
        handleLoadAllStagedRows(payload);
      }
    } catch (err) {
      setPreviewError(err);
    } finally {
      setIsPreviewing(false);
    }
  };

  // Load all persisted pages beyond 50 by creating staging batch and calling rows pagination API
  const handleLoadAllStagedRows = async (
    customPayload?: PreviewImportInput,
  ) => {
    setIsLoadingPages(true);
    setStagingError(null);
    try {
      const payload = customPayload || buildPreviewPayload();
      let currentBatchId = batchId;

      // 1. Create or retrieve persisted batch
      if (!currentBatchId) {
        const createKey = generateUuid();
        const createRes = await callAdmin((token) =>
          adminImportApi.create(token, payload, createKey),
        );
        currentBatchId = createRes.data.batchId;
        setBatchId(currentBatchId);
        setCreatedBatch(createRes.data);
      }

      // 2. Fetch page 1
      const page1Res = await callAdmin((token) =>
        adminImportApi.rows(token, currentBatchId!, {
          page: 1,
          limit: PAGE_SIZE,
        }),
      );
      const allRows: (ImportPreviewRow | ImportPersistedRow)[] = [
        ...page1Res.data,
      ];

      // 3. Fetch subsequent pages (page 2, 3...)
      const totalPages = page1Res.meta.totalPages;
      for (let p = 2; p <= totalPages; p++) {
        const nextRes = await callAdmin((token) =>
          adminImportApi.rows(token, currentBatchId!, {
            page: p,
            limit: PAGE_SIZE,
          }),
        );
        allRows.push(...nextRes.data);
      }

      setStagedRows(allRows);
      initializeRowDecisions(allRows);
    } catch (err) {
      setStagingError(err);
    } finally {
      setIsLoadingPages(false);
    }
  };

  // Determine active rows for Step 2 (prefer staged rows, fallback to previewData.rows)
  const activeRows = useMemo(() => {
    if (stagedRows.length > 0) return stagedRows;
    return previewData?.rows || [];
  }, [stagedRows, previewData]);

  // Filter preview/staged rows
  const filteredRows = useMemo(() => {
    if (activeRows.length === 0) return [];
    switch (statusFilter) {
      case 'READY':
        return activeRows.filter((r) => r.status === 'READY');
      case 'NEEDS_REVIEW':
        return activeRows.filter((r) => r.status === 'NEEDS_REVIEW');
      case 'INVALID':
        return activeRows.filter((r) => r.status === 'INVALID');
      case 'DUPLICATE':
        return activeRows.filter((r) =>
          r.diagnostics.some((d) =>
            ['DUPLICATE_IN_FILE', 'SENSE_EXISTS', 'ENTRY_EXISTS'].includes(
              d.code,
            ),
          ),
        );
      case 'ALL':
      default:
        return activeRows;
    }
  }, [activeRows, statusFilter]);

  // Paginated slice for current page
  const totalFilteredCount = filteredRows.length;
  const totalPages = Math.max(1, Math.ceil(totalFilteredCount / PAGE_SIZE));
  const paginatedRows = useMemo(() => {
    const startIndex = (currentPage - 1) * PAGE_SIZE;
    return filteredRows.slice(startIndex, startIndex + PAGE_SIZE);
  }, [filteredRows, currentPage]);

  // Decision breakdown counts calculated across ALL rows
  const decisionStats = useMemo(() => {
    if (activeRows.length === 0)
      return { create: 0, reuse: 0, skip: 0, invalidCount: 0 };
    let create = 0;
    let reuse = 0;
    let skip = 0;
    let invalidCount = 0;

    for (const row of activeRows) {
      if (row.status === 'INVALID') {
        invalidCount++;
        skip++;
        continue;
      }
      const dec = rowDecisions[row.rowNumber]?.action ?? 'CREATE';
      if (dec === 'CREATE') create++;
      else if (dec === 'REUSE') reuse++;
      else skip++;
    }

    return { create, reuse, skip, invalidCount };
  }, [activeRows, rowDecisions]);

  // Execute Commit Flow: Create Batch (if not staged) -> Load all rows -> Commit Batch
  const handleExecuteCommit = async () => {
    if (!previewData || isSubmittingRef.current) return;
    setCommitError(null);
    setIsCommitting(true);
    isSubmittingRef.current = true;

    try {
      const payload = buildPreviewPayload();
      let currentBatchId = batchId;
      let currentRevision = batchView?.revision || createdBatch?.revision || 1;
      let currentPreviewHash =
        batchView?.previewHash ||
        createdBatch?.previewHash ||
        previewData.previewHash;
      let allServerRows: (ImportPreviewRow | ImportPersistedRow)[] = stagedRows;

      // 1. Create persisted batch if not yet staged
      if (!currentBatchId) {
        const createKey = generateUuid();
        savePendingOp({
          type: 'CREATE',
          idempotencyKey: createKey,
          payload,
        });

        const createRes = await callAdmin((token) =>
          adminImportApi.create(token, payload, createKey),
        );
        const batch = createRes.data;
        currentBatchId = batch.batchId;
        currentRevision = batch.revision;
        currentPreviewHash = batch.previewHash;
        setBatchId(currentBatchId);
        setCreatedBatch(batch);
        allServerRows = batch.rows;
      }

      // 2. If the batch has more rows than current in-memory rows, load all pages
      const totalExpected =
        batchView?.counts?.totalRows ||
        createdBatch?.summary.total ||
        previewData.summary.total;
      if (
        allServerRows.length < totalExpected ||
        (allServerRows.length === 50 && totalExpected > 50)
      ) {
        const page1Res = await callAdmin((token) =>
          adminImportApi.rows(token, currentBatchId!, {
            page: 1,
            limit: PAGE_SIZE,
          }),
        );
        const collected: (ImportPreviewRow | ImportPersistedRow)[] = [
          ...page1Res.data,
        ];
        for (let p = 2; p <= page1Res.meta.totalPages; p++) {
          const nextRes = await callAdmin((token) =>
            adminImportApi.rows(token, currentBatchId!, {
              page: p,
              limit: PAGE_SIZE,
            }),
          );
          collected.push(...nextRes.data);
        }
        allServerRows = collected;
        setStagedRows(collected);
      }

      // 3. Map user decisions to server row IDs for ALL rows
      const commitDecisions: ImportDecisionInput[] = [];

      for (const serverRow of allServerRows) {
        const userDecision = rowDecisions[serverRow.rowNumber] ?? {
          action: serverRow.status === 'INVALID' ? 'SKIP' : 'CREATE',
        };

        const serverId = 'id' in serverRow && serverRow.id ? serverRow.id : '';
        if (!serverId) continue;

        if (serverRow.status === 'INVALID' || userDecision.action === 'SKIP') {
          commitDecisions.push({
            rowId: serverId,
            action: 'SKIP',
            reason: userDecision.reason || 'Bỏ qua dòng này',
          });
          continue;
        }

        // Get confirmed fields from candidate
        const confirmedFields = Object.keys(serverRow.candidate);

        if (userDecision.action === 'REUSE') {
          commitDecisions.push({
            rowId: serverId,
            action: 'REUSE',
            entryId:
              'existing' in serverRow ? serverRow.existing?.entryId : undefined,
            senseId:
              'existing' in serverRow
                ? serverRow.existing?.senseIds?.[0]
                : undefined,
            confirmSourceRights: true,
            confirmCefr: true,
            confirmedFields,
          });
        } else {
          commitDecisions.push({
            rowId: serverId,
            action: 'CREATE',
            entryId:
              'existing' in serverRow ? serverRow.existing?.entryId : undefined,
            confirmSourceRights: true,
            confirmCefr: true,
            confirmedFields,
          });
        }
      }

      // Check backend contract boundary (1–100 decisions)
      if (commitDecisions.length === 0) {
        throw new ApiClientError(
          400,
          'EMPTY_SELECTION',
          'Không có dòng nào để thực thi cam kết.',
        );
      }

      if (commitDecisions.length > MAX_COMMIT_DECISIONS) {
        throw new ApiClientError(
          400,
          'DECISION_LIMIT_EXCEEDED',
          `Số lượng quyết định (${commitDecisions.length}) vượt quá giới hạn tối đa 100 dòng cho mỗi lần cam kết. Vui lòng chọn tối đa 100 dòng.`,
        );
      }

      // 4. Commit batch decisions (POST /admin/content-imports/:id/commit with Idempotency-Key)
      const commitKey = generateUuid();
      const commitInput: CommitImportInput = {
        expectedRevision: currentRevision,
        previewHash: currentPreviewHash,
        decisions: commitDecisions,
      };

      // Save pending commit operation before making HTTP request
      savePendingOp({
        type: 'COMMIT',
        batchId: currentBatchId,
        idempotencyKey: commitKey,
        expectedRevision: currentRevision,
        previewHash: currentPreviewHash,
        payload: commitInput,
        targetSummary: {
          topicTitle:
            targetType === 'NEW_TOPIC' ? newTopicTitle : selectedTopicId,
          cefrLevel: newTopicLevel,
          totalRows: commitDecisions.length,
        },
      });

      const commitRes = await callAdmin((token) =>
        adminImportApi.commit(token, currentBatchId!, commitInput, commitKey),
      );

      // On successful completion, clear pending operation
      clearPendingOp();
      setLostResponseOp(null);

      // If commit returns only a subset of result rows (e.g. 50), load all rows for results ledger
      let resultRows = commitRes.data.rows;
      if (
        commitRes.data.counts?.totalRows &&
        commitRes.data.counts.totalRows > resultRows.length
      ) {
        try {
          const resRows = await callAdmin((token) =>
            adminImportApi.rows(token, currentBatchId!, {
              page: 1,
              limit: PAGE_SIZE,
            }),
          );
          const allResultRows = [...resRows.data];
          for (let p = 2; p <= resRows.meta.totalPages; p++) {
            const nextP = await callAdmin((token) =>
              adminImportApi.rows(token, currentBatchId!, {
                page: p,
                limit: PAGE_SIZE,
              }),
            );
            allResultRows.push(...nextP.data);
          }
          resultRows = allResultRows.map((r) => ({
            id: r.id,
            rowNumber: r.rowNumber,
            status: r.status,
            diagnostics: r.diagnostics,
            result: r.result,
            retryable: r.retryable,
          }));
        } catch {
          // Fall back to commitRes.data.rows
        }
      }

      setActionResult({
        ...commitRes.data,
        rows: resultRows,
      });
      setBatchView(commitRes.data);
      setIsCommitModalOpen(false);
      setActiveStep(4);
    } catch (err) {
      setCommitError(err);
      // Check if error is an interrupted network/lost response
      const pending = getPendingOp();
      if (
        pending &&
        (err instanceof TypeError ||
          (err instanceof ApiClientError &&
            (err.status >= 500 ||
              err.status === 0 ||
              err.code === 'NETWORK_ERROR')))
      ) {
        setLostResponseOp(pending);
        setIsCommitModalOpen(false);
      }
    } finally {
      setIsCommitting(false);
      isSubmittingRef.current = false;
    }
  };

  // Reconcile status with backend for a pending/lost operation
  const handleReconcileStatus = async () => {
    const pending = lostResponseOp || getPendingOp();
    if (!pending?.batchId) return;

    setIsReconciling(true);
    setReconcileMessage(null);
    try {
      const batchRes = await callAdmin((token) =>
        adminImportApi.get(token, pending.batchId!),
      );
      const batch = batchRes.data;
      setBatchView(batch);
      setBatchId(batch.batchId);

      // Check if server already settled the batch
      if (['SUCCEEDED', 'PARTIAL_FAILED', 'FAILED'].includes(batch.status)) {
        const rowsRes = await callAdmin((token) =>
          adminImportApi.rows(token, batch.batchId, {
            page: 1,
            limit: PAGE_SIZE,
          }),
        );
        const collected = [...rowsRes.data];
        for (let p = 2; p <= rowsRes.meta.totalPages; p++) {
          const nextP = await callAdmin((token) =>
            adminImportApi.rows(token, batch.batchId, {
              page: p,
              limit: PAGE_SIZE,
            }),
          );
          collected.push(...nextP.data);
        }

        setActionResult({
          ...batch,
          rows: collected.map((r) => ({
            id: r.id,
            rowNumber: r.rowNumber,
            status: r.status,
            diagnostics: r.diagnostics,
            result: r.result,
            retryable: r.retryable,
          })),
        });

        clearPendingOp();
        setLostResponseOp(null);
        setIsCommitModalOpen(false);
        setActiveStep(4);
      } else if (batch.status === 'RUNNING') {
        setReconcileMessage(
          'Máy chủ đang thực thi lô dữ liệu trong phiên (RUNNING). Vui lòng đợi trong giây lát và đối soát lại.',
        );
      } else {
        setReconcileMessage(
          'Máy chủ chưa thực hiện cam kết. Bạn có thể bấm "Gửi lại với cùng khóa" để tiếp tục.',
        );
      }
    } catch (err) {
      setCommitError(err);
    } finally {
      setIsReconciling(false);
    }
  };

  // Replay pending commit using the EXACT SAME idempotency key and body
  const handleReplayPendingCommit = async () => {
    const pending = lostResponseOp || getPendingOp();
    if (!pending?.batchId || !pending.payload) return;

    setIsCommitting(true);
    try {
      const commitRes = await callAdmin((token) =>
        adminImportApi.commit(
          token,
          pending.batchId!,
          pending.payload as CommitImportInput,
          pending.idempotencyKey,
        ),
      );

      clearPendingOp();
      setLostResponseOp(null);
      setActionResult(commitRes.data);
      setBatchView(commitRes.data);
      setIsCommitModalOpen(false);
      setActiveStep(4);
    } catch (err) {
      if (err instanceof ApiClientError && err.code === 'ACTION_RUNNING') {
        setReconcileMessage(
          'Giao dịch đang chạy trên máy chủ. Vui lòng bấm đối soát trạng thái.',
        );
      } else {
        setCommitError(err);
      }
    } finally {
      setIsCommitting(false);
    }
  };

  // Dismiss pending operation manually
  const handleDismissPendingOp = () => {
    clearPendingOp();
    setLostResponseOp(null);
    setReconcileMessage(null);
  };

  // Retry failed row (POST /admin/content-imports/:id/retry)
  const handleRetryRow = async (rowId: string) => {
    if (!batchId || !batchView || isSubmittingRef.current) return;
    setRetryError(null);
    setRetryingRowId(rowId);
    isSubmittingRef.current = true;

    try {
      const retryKey = generateUuid();
      const retryBody = {
        expectedRevision: batchView.revision,
        rowIds: [rowId],
      };

      savePendingOp({
        type: 'RETRY',
        batchId,
        idempotencyKey: retryKey,
        payload: retryBody,
      });

      const res = await callAdmin((token) =>
        adminImportApi.retry(token, batchId, retryBody, retryKey),
      );

      clearPendingOp();
      setActionResult(res.data);
      setBatchView(res.data);
    } catch (err) {
      setRetryError(err);
    } finally {
      setRetryingRowId(null);
      isSubmittingRef.current = false;
    }
  };

  // Refresh batch status & rows synchronously (GET /admin/content-imports/:id & /rows)
  const handleRefreshBatch = async () => {
    if (!batchId) return;
    setIsRefreshingBatch(true);
    try {
      const batchRes = await callAdmin((token) =>
        adminImportApi.get(token, batchId),
      );
      setBatchView(batchRes.data);

      const rowsRes = await callAdmin((token) =>
        adminImportApi.rows(token, batchId, { page: 1, limit: PAGE_SIZE }),
      );
      const allRows = [...rowsRes.data];
      for (let p = 2; p <= rowsRes.meta.totalPages; p++) {
        const nextP = await callAdmin((token) =>
          adminImportApi.rows(token, batchId, { page: p, limit: PAGE_SIZE }),
        );
        allRows.push(...nextP.data);
      }

      setActionResult({
        ...batchRes.data,
        rows: allRows.map((r) => ({
          id: r.id,
          rowNumber: r.rowNumber,
          status: r.status,
          diagnostics: r.diagnostics,
          result: r.result,
          retryable: r.retryable,
        })),
      });
    } catch (err) {
      setRetryError(err);
    } finally {
      setIsRefreshingBatch(false);
    }
  };

  // Reset form to start a new batch
  const handleReset = () => {
    clearPendingOp();
    setLostResponseOp(null);
    setActiveStep(1);
    setSourceText('');
    setFileName('');
    setFileSize(0);
    setInputError(null);
    setPreviewData(null);
    setPreviewError(null);
    setStagedRows([]);
    setCurrentPage(1);
    setRowDecisions({});
    setBatchId(null);
    setBatchView(null);
    setActionResult(null);
    setConfirmSourceRights(false);
    setConfirmCefr(false);
    setCommitError(null);
    setRetryError(null);
  };

  return (
    <div className="space-y-6">
      {/* Top Header & Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/50 pb-5">
        <PageHeading step="Content Studio" title="Nhập từ vựng hàng loạt">
          <p>
            Nhập danh sách từ vựng chuẩn hóa từ tệp CSV hoặc JSON theo API Text
            Import đồng bộ.
          </p>
        </PageHeading>

        <div className="flex items-center gap-2">
          <Link
            className={`${secondaryButton} gap-2 shadow-xs`}
            href="/admin/content"
          >
            <ArrowLeft aria-hidden className="size-4" />
            <span>Về Content Studio</span>
          </Link>
          {activeStep > 1 && (
            <Button
              className={`${secondaryButton} gap-2 shadow-xs`}
              onClick={handleReset}
            >
              <RotateCcw aria-hidden className="size-4" />
              <span>Nhập lô mới</span>
            </Button>
          )}
        </div>
      </div>

      {/* Stepper Indicator */}
      <nav aria-label="Tiến trình nhập hàng loạt" className="w-full">
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
          {[
            { step: 1, label: 'Nguồn & Chủ đề' },
            { step: 2, label: 'Xem trước & Xác thực' },
            { step: 3, label: 'Cam kết & Xác nhận' },
            { step: 4, label: 'Kết quả xử lý' },
          ].map((item) => {
            const isCurrent = activeStep === item.step;
            const isCompleted = activeStep > item.step;
            return (
              <li
                key={item.step}
                className={`flex items-center gap-2.5 rounded-xl border p-3 text-xs font-semibold transition-all sm:text-sm ${
                  isCurrent
                    ? 'border-primary bg-primary/10 text-primary shadow-xs'
                    : isCompleted
                      ? 'border-border/80 bg-surface text-foreground'
                      : 'border-border/40 bg-surface/40 text-text-muted opacity-70'
                }`}
              >
                <span
                  className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    isCurrent
                      ? 'bg-primary text-primary-foreground'
                      : isCompleted
                        ? 'bg-foreground text-background'
                        : 'bg-muted text-text-muted'
                  }`}
                >
                  {item.step}
                </span>
                <span className="truncate">
                  {item.step}. {item.label}
                </span>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Reconciliation / Lost Response Recovery Alert Banner */}
      {lostResponseOp && (
        <Alert className="border-amber-500 bg-amber-50/90 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <h4 className="font-bold text-sm flex items-center gap-2">
                <AlertTriangle className="size-4 text-amber-600" />
                Phát hiện giao dịch chưa xác nhận kết quả (Pending / Lost
                Response)
              </h4>
              <p className="text-xs text-amber-800 dark:text-amber-300">
                Thao tác cam kết với khóa Idempotency{' '}
                <code className="font-mono font-bold bg-amber-200/60 dark:bg-amber-900/50 px-1 rounded">
                  {lostResponseOp.idempotencyKey.slice(0, 8)}...
                </code>{' '}
                đã được gửi đến máy chủ. Phản hồi mạng bị gián đoạn hoặc quá hạn
                thời gian chờ (timeout).
              </p>
              {reconcileMessage && (
                <p className="text-xs font-semibold text-amber-900 dark:text-amber-200 mt-1">
                  {reconcileMessage}
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                size="sm"
                className="bg-amber-600 hover:bg-amber-700 text-white font-medium text-xs h-8 gap-1.5"
                disabled={isReconciling || isCommitting}
                onClick={handleReconcileStatus}
              >
                {isReconciling ? (
                  <RefreshCw className="size-3.5 animate-spin" />
                ) : null}
                <span>Đối soát trạng thái máy chủ</span>
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs border-amber-600 text-amber-900 hover:bg-amber-100 dark:text-amber-200"
                disabled={isReconciling || isCommitting}
                onClick={handleReplayPendingCommit}
              >
                <span>Gửi lại với cùng khóa</span>
              </Button>
              <Button
                size="sm"
                variant="ghost"
                className="h-8 text-xs text-text-muted hover:text-foreground"
                onClick={handleDismissPendingOp}
              >
                Bỏ qua
              </Button>
            </div>
          </div>
        </Alert>
      )}

      {/* STEP 1: Configuration & Source Data */}
      {activeStep === 1 && (
        <div className="space-y-6">
          {/* Top Form Grid */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Format & Target Configuration */}
            <Card className="space-y-5 rounded-2xl border-border/80 bg-surface p-5 shadow-xs">
              <div className="border-b border-border/50 pb-3">
                <h3 className="text-base font-bold text-foreground">
                  1. Cấu hình định dạng & Chủ đề đích
                </h3>
                <p className="text-xs text-text-muted mt-0.5">
                  Thiết lập chuẩn nạp và gắn từ vựng vào một chủ đề DRAFT duy
                  nhất.
                </p>
              </div>

              {/* Format selection */}
              <div className="space-y-2">
                <Label className="text-xs font-semibold text-foreground">
                  Định dạng tệp nguồn (Format)
                </Label>
                <div className="grid grid-cols-2 gap-3">
                  <Button
                    type="button"
                    variant={format === 'CSV' ? 'default' : 'outline'}
                    className={`justify-start gap-2.5 h-11 text-xs font-semibold ${
                      format === 'CSV'
                        ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                        : 'border-border hover:bg-muted/30'
                    }`}
                    onClick={() => setFormat('CSV')}
                  >
                    <FileSpreadsheet className="size-4" />
                    <span>CSV (Dấu phẩy / UTF-8)</span>
                  </Button>

                  <Button
                    type="button"
                    variant={format === 'JSON' ? 'default' : 'outline'}
                    className={`justify-start gap-2.5 h-11 text-xs font-semibold ${
                      format === 'JSON'
                        ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                        : 'border-border hover:bg-muted/30'
                    }`}
                    onClick={() => setFormat('JSON')}
                  >
                    <FileText className="size-4" />
                    <span>JSON (Mảng từ vựng)</span>
                  </Button>
                </div>
              </div>

              {/* Target Type selection */}
              <div className="space-y-2">
                <Label className="text-xs font-semibold text-foreground">
                  Mục tiêu nạp (Target Topic)
                </Label>
                <div className="grid grid-cols-2 gap-3">
                  <Button
                    type="button"
                    variant={targetType === 'NEW_TOPIC' ? 'default' : 'outline'}
                    className={`justify-start gap-2.5 h-11 text-xs font-semibold ${
                      targetType === 'NEW_TOPIC'
                        ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                        : 'border-border hover:bg-muted/30'
                    }`}
                    onClick={() => setTargetType('NEW_TOPIC')}
                  >
                    <FolderPlus className="size-4" />
                    <span>Tạo chủ đề DRAFT mới</span>
                  </Button>

                  <Button
                    type="button"
                    variant={
                      targetType === 'EXISTING_TOPIC' ? 'default' : 'outline'
                    }
                    className={`justify-start gap-2.5 h-11 text-xs font-semibold ${
                      targetType === 'EXISTING_TOPIC'
                        ? 'border-primary bg-primary text-primary-foreground shadow-xs'
                        : 'border-border hover:bg-muted/30'
                    }`}
                    onClick={handleSelectExistingTopic}
                  >
                    <FolderOpen className="size-4" />
                    <span>Chủ đề DRAFT có sẵn</span>
                  </Button>
                </div>
              </div>

              {/* New Topic Fields */}
              {targetType === 'NEW_TOPIC' ? (
                <div className="space-y-3.5 rounded-xl border border-border/70 bg-muted/20 p-4">
                  <div className="space-y-1.5">
                    <Label
                      htmlFor="new-topic-title"
                      className="text-xs font-medium text-foreground"
                    >
                      Tên chủ đề mới *
                    </Label>
                    <Input
                      id="new-topic-title"
                      className={`${inputClass} text-xs`}
                      value={newTopicTitle}
                      onChange={(e) => handleTitleChange(e.target.value)}
                      placeholder="Ví dụ: Từ vựng giao tiếp A1"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="new-topic-slug"
                        className="text-xs font-medium text-foreground"
                      >
                        Slug (Định danh URL) *
                      </Label>
                      <Input
                        id="new-topic-slug"
                        className={`${inputClass} text-xs font-mono`}
                        value={newTopicSlug}
                        onChange={(e) => setNewTopicSlug(e.target.value)}
                        placeholder="tu-vung-giao-tiep-a1"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="new-topic-level"
                        className="text-xs font-medium text-foreground"
                      >
                        Cấp độ CEFR mục tiêu *
                      </Label>
                      <NativeSelect
                        id="new-topic-level"
                        className="h-9 text-xs"
                        value={newTopicLevel}
                        onChange={(e) =>
                          setNewTopicLevel(e.target.value as CefrCode)
                        }
                      >
                        {CEFR_CODES.map((lvl) => (
                          <option key={lvl} value={lvl}>
                            {lvl}
                          </option>
                        ))}
                      </NativeSelect>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label
                      htmlFor="new-topic-desc"
                      className="text-xs font-medium text-foreground"
                    >
                      Mô tả chủ đề
                    </Label>
                    <Input
                      id="new-topic-desc"
                      className={`${inputClass} text-xs`}
                      value={newTopicDesc}
                      onChange={(e) => setNewTopicDesc(e.target.value)}
                      placeholder="Mô tả ngắn gọn về chủ đề..."
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-2 rounded-xl border border-border/70 bg-muted/20 p-4">
                  <Label
                    htmlFor="select-draft-topic"
                    className="text-xs font-medium text-foreground"
                  >
                    Chọn chủ đề DRAFT *
                  </Label>
                  {loadingTopics ? (
                    <div className="flex items-center gap-2 text-xs text-text-muted py-2">
                      <RefreshCw className="size-3.5 animate-spin" />
                      <span>Đang tải danh sách chủ đề DRAFT...</span>
                    </div>
                  ) : draftTopics.length === 0 ? (
                    <Alert className="border-amber-500/30 bg-amber-50/50 text-amber-900 text-xs py-2 dark:bg-amber-950/20 dark:text-amber-200">
                      Chưa có chủ đề DRAFT nào trong hệ thống. Vui lòng chọn
                      &quot;Tạo chủ đề DRAFT mới&quot;.
                    </Alert>
                  ) : (
                    <NativeSelect
                      id="select-draft-topic"
                      className="h-10 text-xs"
                      value={selectedTopicId}
                      onChange={(e) => setSelectedTopicId(e.target.value)}
                    >
                      {draftTopics.map((topic) => (
                        <option key={topic.id} value={topic.id}>
                          {topic.title} ({topic.cefrLevel}) — {topic.slug}
                        </option>
                      ))}
                    </NativeSelect>
                  )}
                </div>
              )}
            </Card>

            {/* Source Declaration & Legal Constraints */}
            <Card className="space-y-5 rounded-2xl border-border/80 bg-surface p-5 shadow-xs">
              <div className="border-b border-border/50 pb-3">
                <h3 className="text-base font-bold text-foreground">
                  2. Khai báo bản quyền nguồn (Source Rights)
                </h3>
                <p className="text-xs text-text-muted mt-0.5">
                  Chỉ hỗ trợ nội dung tự biên soạn (Self-authored). Không hỗ trợ
                  tự ý trích xuất URL hoặc bên thứ ba.
                </p>
              </div>

              <div className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="source-provider"
                    className="text-xs font-medium text-foreground"
                  >
                    Tác giả / Đơn vị cung cấp nội dung (Provider) *
                  </Label>
                  <Input
                    id="source-provider"
                    className={`${inputClass} text-xs`}
                    value={provider}
                    onChange={(e) => setProvider(e.target.value)}
                    placeholder="VocaStep Editorial Team"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="source-attribution"
                    className="text-xs font-medium text-foreground"
                  >
                    Ghi chú bản quyền / Nguồn gốc biên soạn (Attribution)
                  </Label>
                  <Input
                    id="source-attribution"
                    className={`${inputClass} text-xs`}
                    value={attribution}
                    onChange={(e) => setAttribution(e.target.value)}
                    placeholder="Nội dung biên soạn nội bộ cho chương trình đào tạo..."
                  />
                </div>
              </div>

              <div className="rounded-xl border border-border/60 bg-muted/30 p-3.5 space-y-2 text-xs text-text-muted">
                <div className="flex items-center gap-2 font-semibold text-foreground">
                  <ShieldCheck className="size-4 text-emerald-600" />
                  <span>Quy định an toàn & Chất lượng biên tập</span>
                </div>
                <ul className="list-disc pl-4 space-y-1 text-[11px] leading-relaxed">
                  <li>
                    Tối đa <strong>2 MiB</strong> cho tệp nguồn, tối đa{' '}
                    <strong>1.000 dòng dữ liệu</strong>.
                  </li>
                  <li>
                    Định dạng CSV cho phép tối đa <strong>9 cột hợp lệ</strong>:
                    headword, meaningVi, cefrLevel (bắt buộc) cùng ipa,
                    partOfSpeech, definitionEn, exampleSentence,
                    exampleTranslationVi, clientRowId.
                  </li>
                  <li>
                    Từ vựng nạp vào ở trạng thái <strong>DRAFT</strong> và chưa
                    có media. Cần vượt qua Publication Gate trước khi xuất bản.
                  </li>
                </ul>
              </div>
            </Card>
          </div>

          {/* Source Data Input Area */}
          <Card className="space-y-4 rounded-2xl border-border/80 bg-surface p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 pb-3">
              <div>
                <h3 className="text-base font-bold text-foreground">
                  3. Dữ liệu từ vựng nguồn ({format})
                </h3>
                <p className="text-xs text-text-muted mt-0.5">
                  Tải lên tệp từ máy tính hoặc dán trực tiếp nội dung văn bản
                  bên dưới.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs font-medium gap-1.5"
                  onClick={() => handleLoadSample(format)}
                >
                  <Info className="size-3.5" />
                  <span>Nạp dữ liệu mẫu thử nghiệm</span>
                </Button>

                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs font-medium gap-1.5"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <UploadCloud className="size-3.5" />
                  <span>Chọn tệp {format}...</span>
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept={
                    format === 'CSV'
                      ? '.csv,text/csv'
                      : '.json,application/json'
                  }
                  className="hidden"
                  onChange={handleFileChange}
                />
              </div>
            </div>

            {/* File info banner if uploaded */}
            {fileName && (
              <div className="flex items-center justify-between rounded-xl border border-primary/30 bg-primary/5 px-3.5 py-2.5 text-xs">
                <div className="flex items-center gap-2 font-medium text-foreground">
                  <FileText className="size-4 text-primary" />
                  <span>{fileName}</span>
                  <span className="text-text-muted">
                    ({formatBytes(fileSize)})
                  </span>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 px-2 text-xs text-text-muted hover:text-destructive"
                  onClick={() => {
                    setFileName('');
                    setFileSize(0);
                    setSourceText('');
                  }}
                >
                  Gỡ bỏ tệp
                </Button>
              </div>
            )}

            {/* Input Error Banner */}
            {inputError && (
              <Alert className="border-destructive/40 bg-destructive/10 text-destructive text-xs py-2.5">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="size-4 shrink-0" />
                  <span>{inputError}</span>
                </div>
              </Alert>
            )}

            {/* Textarea for CSV/JSON */}
            <div className="space-y-1.5">
              <Textarea
                className="font-mono text-xs leading-relaxed min-h-[220px] resize-y"
                placeholder={
                  format === 'CSV'
                    ? 'headword,meaningVi,cefrLevel,ipa,partOfSpeech\napple,quả táo,A1,/ˈæp.əl/,noun\nbanana,quả chuối,A1,/bəˈnæn.ə/,noun'
                    : '[\n  {\n    "headword": "apple",\n    "meaningVi": "quả táo",\n    "cefrLevel": "A1"\n  }\n]'
                }
                value={sourceText}
                onChange={(e) => {
                  setSourceText(e.target.value);
                  setFileSize(new Blob([e.target.value]).size);
                  if (inputError) setInputError(null);
                }}
              />
              <div className="flex items-center justify-between text-[11px] text-text-muted px-1">
                <span>
                  Độ dài: {sourceText.length} ký tự ({formatBytes(fileSize)} /
                  tối đa 2 MiB)
                </span>
                <span>
                  {format === 'CSV'
                    ? 'Hỗ trợ UTF-8 với hoặc không có BOM'
                    : 'Mảng JSON hợp lệ'}
                </span>
              </div>
            </div>

            {/* Preview Action Button */}
            <div className="flex items-center justify-end pt-3 border-t border-border/50">
              <Button
                className={`${primaryButton} gap-2`}
                disabled={isPreviewing}
                onClick={handleRunPreview}
              >
                {isPreviewing ? (
                  <RefreshCw className="size-4 animate-spin" />
                ) : (
                  <Upload className="size-4" />
                )}
                <span>Kiểm tra xem trước</span>
              </Button>
            </div>
          </Card>

          {/* Preview Execution Error */}
          {Boolean(previewError) && <AdminErrorDisplay error={previewError} />}
        </div>
      )}

      {/* STEP 2: Preview & Validation Feedback */}
      {activeStep === 2 && previewData && (
        <div className="space-y-6">
          {/* Summary KPI Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Card className="rounded-2xl border-border/80 bg-surface p-4 shadow-xs">
              <span className="text-xs font-medium text-text-muted">
                Tổng số dòng
              </span>
              <p className="text-2xl font-black text-foreground mt-1">
                {previewData.summary.total}
              </p>
            </Card>

            <Card className="rounded-2xl border-emerald-500/30 bg-emerald-50/50 p-4 shadow-xs dark:bg-emerald-950/20">
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                Hợp lệ (Ready)
              </span>
              <p className="text-2xl font-black text-emerald-700 dark:text-emerald-400 mt-1">
                {previewData.summary.valid}
              </p>
            </Card>

            <Card className="rounded-2xl border-amber-500/30 bg-amber-50/50 p-4 shadow-xs dark:bg-amber-950/20">
              <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                Cảnh báo (Warnings)
              </span>
              <p className="text-2xl font-black text-amber-700 dark:text-amber-400 mt-1">
                {previewData.summary.warnings}
              </p>
            </Card>

            <Card className="rounded-2xl border-destructive/30 bg-destructive/10 p-4 shadow-xs">
              <span className="text-xs font-medium text-destructive">
                Lỗi chặn nạp (Invalid)
              </span>
              <p className="text-2xl font-black text-destructive mt-1">
                {previewData.summary.invalid}
              </p>
            </Card>

            <Card className="rounded-2xl border-indigo-500/30 bg-indigo-50/50 p-4 shadow-xs dark:bg-indigo-950/20">
              <span className="text-xs font-medium text-indigo-700 dark:text-indigo-400">
                Trùng lặp (Duplicates)
              </span>
              <p className="text-2xl font-black text-indigo-700 dark:text-indigo-400 mt-1">
                {previewData.summary.duplicates}
              </p>
            </Card>
          </div>

          {/* Staging status or error */}
          {Boolean(stagingError) && <AdminErrorDisplay error={stagingError} />}

          {/* Truncated notice banner with manual pagination load button */}
          {(previewData.summary.total > 50 || previewData.truncated) && (
            <Alert className="border-primary/40 bg-primary/5 text-foreground py-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <Info className="size-4 text-primary shrink-0" />
                  <span>
                    Tệp chứa <strong>{previewData.summary.total} dòng</strong>.
                    Đã tải <strong>{activeRows.length} dòng</strong> vào bộ nhớ
                    kiểm duyệt.
                  </span>
                </div>
                {activeRows.length < previewData.summary.total && (
                  <Button
                    size="sm"
                    className="h-8 text-xs font-medium shrink-0 bg-primary text-primary-foreground"
                    disabled={isLoadingPages}
                    onClick={() => handleLoadAllStagedRows()}
                  >
                    {isLoadingPages ? (
                      <RefreshCw className="size-3.5 animate-spin mr-1" />
                    ) : null}
                    <span>Tải tất cả {previewData.summary.total} dòng</span>
                  </Button>
                )}
              </div>
            </Alert>
          )}

          {/* Filter Pills Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'ALL', label: `Tất cả (${activeRows.length})` },
                { id: 'READY', label: `Hợp lệ (${previewData.summary.valid})` },
                {
                  id: 'NEEDS_REVIEW',
                  label: `Cần xem xét (${activeRows.filter((r) => r.status === 'NEEDS_REVIEW').length})`,
                },
                {
                  id: 'INVALID',
                  label: `Lỗi (${previewData.summary.invalid})`,
                },
                {
                  id: 'DUPLICATE',
                  label: `Trùng lặp (${previewData.summary.duplicates})`,
                },
              ].map((pill) => (
                <Button
                  key={pill.id}
                  size="sm"
                  variant={statusFilter === pill.id ? 'default' : 'outline'}
                  className="h-8 text-xs font-medium"
                  onClick={() => {
                    setStatusFilter(pill.id as RowFilterType);
                    setCurrentPage(1);
                  }}
                >
                  {pill.label}
                </Button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <Badge variant="outline" className="text-xs">
                Trang {currentPage} / {totalPages} ({totalFilteredCount} dòng
                lọc)
              </Badge>
            </div>
          </div>

          {/* Staging Preview Table */}
          <Card className="overflow-hidden rounded-2xl border-border/80 bg-surface shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="border-b border-border/60 bg-muted/40 font-semibold text-text-muted">
                  <tr>
                    <th className="p-3 w-12 text-center">#</th>
                    <th className="p-3">Từ vựng (Headword)</th>
                    <th className="p-3">Nghĩa tiếng Việt</th>
                    <th className="p-3 w-20">CEFR</th>
                    <th className="p-3">Từ loại / IPA</th>
                    <th className="p-3">Chẩn đoán & Trạng thái</th>
                    <th className="p-3 w-36">Quyết định nạp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {paginatedRows.map((row) => {
                    const hasError = row.diagnostics.some(
                      (d) => d.severity === 'ERROR',
                    );
                    const decision =
                      rowDecisions[row.rowNumber]?.action ?? 'CREATE';

                    return (
                      <tr
                        key={row.rowNumber}
                        className={`transition-colors ${
                          hasError
                            ? 'bg-destructive/5'
                            : row.status === 'NEEDS_REVIEW'
                              ? 'bg-amber-50/30 dark:bg-amber-950/10'
                              : 'hover:bg-muted/20'
                        }`}
                      >
                        <td className="p-3 text-center font-mono font-medium text-text-muted">
                          {row.rowNumber}
                        </td>

                        <td className="p-3">
                          <span className="font-bold text-foreground text-sm">
                            {row.candidate.headword || (
                              <em className="text-destructive font-normal">
                                [Trống]
                              </em>
                            )}
                          </span>
                        </td>

                        <td className="p-3 text-foreground font-medium">
                          {row.candidate.meaningVi || (
                            <em className="text-destructive font-normal">
                              [Chưa có nghĩa]
                            </em>
                          )}
                        </td>

                        <td className="p-3">
                          <Badge
                            variant="outline"
                            className="font-mono text-[11px]"
                          >
                            {row.candidate.cefrLevel || '—'}
                          </Badge>
                        </td>

                        <td className="p-3 text-text-muted">
                          <div>
                            {row.candidate.partOfSpeech && (
                              <span className="font-semibold text-foreground">
                                {row.candidate.partOfSpeech}
                              </span>
                            )}
                            {row.candidate.ipa && (
                              <span className="font-mono ml-1.5 text-[11px]">
                                {row.candidate.ipa}
                              </span>
                            )}
                          </div>
                          {row.candidate.exampleSentence && (
                            <p className="text-[11px] italic text-text-muted/80 truncate max-w-xs mt-0.5">
                              &ldquo;{row.candidate.exampleSentence}&rdquo;
                            </p>
                          )}
                        </td>

                        <td className="p-3">
                          <div className="space-y-1">
                            {row.status === 'READY' && (
                              <Badge
                                variant="outline"
                                className="border-emerald-500/40 bg-emerald-50 text-emerald-700 text-[10px] dark:bg-emerald-950/30 dark:text-emerald-400"
                              >
                                Hợp lệ
                              </Badge>
                            )}

                            {row.diagnostics.map((diag, idx) => (
                              <div
                                key={idx}
                                className={`flex items-start gap-1 text-[11px] leading-tight ${
                                  diag.severity === 'ERROR'
                                    ? 'text-destructive font-semibold'
                                    : 'text-amber-700 dark:text-amber-400'
                                }`}
                              >
                                {diag.severity === 'ERROR' ? (
                                  <XCircle className="size-3 shrink-0 mt-0.5 text-destructive" />
                                ) : (
                                  <AlertTriangle className="size-3 shrink-0 mt-0.5 text-amber-600" />
                                )}
                                <span>
                                  {diag.field && (
                                    <code className="font-mono font-semibold text-[10px] mr-1 text-muted-foreground">
                                      [{diag.field}]
                                    </code>
                                  )}
                                  <code className="font-mono font-bold">
                                    [{diag.code}]
                                  </code>{' '}
                                  {diag.message}
                                </span>
                              </div>
                            ))}
                          </div>
                        </td>

                        <td className="p-3">
                          {hasError ? (
                            <Badge
                              variant="secondary"
                              className="text-text-muted text-[11px]"
                            >
                              Tự động bỏ qua (SKIP)
                            </Badge>
                          ) : (
                            <NativeSelect
                              className="h-8 text-xs font-medium"
                              value={decision}
                              onChange={(e) => {
                                const newAction = e.target.value as
                                  'CREATE' | 'REUSE' | 'SKIP';
                                setRowDecisions((prev) => ({
                                  ...prev,
                                  [row.rowNumber]: { action: newAction },
                                }));
                              }}
                            >
                              <option value="CREATE">Tạo mới (CREATE)</option>
                              {'existing' in row &&
                                row.existing &&
                                row.existing.senseIds &&
                                row.existing.senseIds.length > 0 && (
                                  <option value="REUSE">
                                    Tái sử dụng (REUSE)
                                  </option>
                                )}
                              <option value="SKIP">Bỏ qua (SKIP)</option>
                            </NativeSelect>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {totalPages > 1 && (
              <div className="flex flex-wrap items-center justify-between border-t border-border/60 bg-muted/20 px-4 py-3 gap-3">
                <div className="text-xs text-text-muted font-medium">
                  Hiển thị dòng {(currentPage - 1) * PAGE_SIZE + 1}–
                  {Math.min(currentPage * PAGE_SIZE, totalFilteredCount)} trên
                  tổng số {totalFilteredCount} dòng
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs px-2.5 font-medium"
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  >
                    Trang trước
                  </Button>
                  <span className="text-xs font-semibold px-2">
                    {currentPage} / {totalPages}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs px-2.5 font-medium"
                    disabled={currentPage === totalPages}
                    onClick={() =>
                      setCurrentPage((p) => Math.min(totalPages, p + 1))
                    }
                  >
                    Trang sau
                  </Button>
                </div>
              </div>
            )}
          </Card>

          {/* Step 2 Bottom Navigation */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border/60 pt-4">
            <Button
              className={`${secondaryButton} gap-2`}
              onClick={() => setActiveStep(1)}
            >
              <ArrowLeft className="size-4" />
              <span>Chỉnh sửa cấu hình & tệp nguồn</span>
            </Button>

            <Button
              className={`${primaryButton} gap-2`}
              disabled={decisionStats.create === 0 && decisionStats.reuse === 0}
              onClick={() => {
                setConfirmSourceRights(false);
                setConfirmCefr(false);
                setIsCommitModalOpen(true);
              }}
            >
              <span>
                Tiến hành xác nhận nạp (
                {decisionStats.create + decisionStats.reuse} dòng)
              </span>
              <ArrowRight className="size-4" />
            </Button>
          </div>
        </div>
      )}

      {/* STEP 3: Confirmation Dialog */}
      <Dialog
        open={isCommitModalOpen}
        onOpenChange={(next) => {
          if (!isCommitting) setIsCommitModalOpen(next);
        }}
      >
        <DialogContent className="max-w-xl rounded-2xl border-border/80 bg-surface p-6 shadow-card">
          <DialogTitle className="text-lg font-bold text-foreground">
            Xác nhận nạp nội dung theo lô
          </DialogTitle>
          <DialogDescription className="text-xs text-text-muted">
            Vui lòng đối soát lại số lượng dòng và xác nhận các cam kết biên tập
            trước khi máy chủ thực thi giao dịch.
          </DialogDescription>

          {Boolean(commitError) && (
            <div className="my-2">
              <AdminErrorDisplay error={commitError} />
            </div>
          )}

          <div className="space-y-4 my-3 text-xs">
            {/* Target Topic Info Box */}
            <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5 space-y-1.5">
              <div className="font-semibold text-foreground text-sm">
                {targetType === 'NEW_TOPIC'
                  ? `Chủ đề mới: ${newTopicTitle}`
                  : `Chủ đề đích: ${draftTopics.find((t) => t.id === selectedTopicId)?.title || selectedTopicId}`}
              </div>
              <div className="flex items-center gap-3 text-text-muted">
                <span>
                  CEFR mục tiêu:{' '}
                  <strong>
                    {targetType === 'NEW_TOPIC'
                      ? newTopicLevel
                      : draftTopics.find((t) => t.id === selectedTopicId)
                          ?.cefrLevel}
                  </strong>
                </span>
                <span>•</span>
                <span>
                  Trạng thái:{' '}
                  <Badge variant="outline" className="text-[10px]">
                    DRAFT
                  </Badge>
                </span>
              </div>
            </div>

            {/* Counts breakdown across all rows */}
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-50/50 p-2.5 dark:bg-emerald-950/20">
                <span className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
                  Tạo mới (CREATE)
                </span>
                <p className="text-lg font-black text-emerald-700 dark:text-emerald-400">
                  {decisionStats.create} dòng
                </p>
              </div>

              <div className="rounded-xl border border-indigo-500/30 bg-indigo-50/50 p-2.5 dark:bg-indigo-950/20">
                <span className="text-[11px] text-indigo-700 dark:text-indigo-400 font-medium">
                  Tái sử dụng (REUSE)
                </span>
                <p className="text-lg font-black text-indigo-700 dark:text-indigo-400">
                  {decisionStats.reuse} dòng
                </p>
              </div>

              <div className="rounded-xl border border-border/80 bg-muted/30 p-2.5">
                <span className="text-[11px] text-text-muted font-medium">
                  Bỏ qua (SKIP)
                </span>
                <p className="text-lg font-black text-foreground">
                  {decisionStats.skip} dòng
                </p>
              </div>
            </div>

            {/* Publication Warning Disclaimer */}
            <div className="rounded-xl border border-amber-500/30 bg-amber-50/50 p-3 text-[11px] leading-relaxed text-amber-900 dark:bg-amber-950/20 dark:text-amber-200">
              <strong>Lưu ý về kiểm duyệt xuất bản: </strong>
              Việc nhập thành công từ vựng DRAFT chưa bao gồm hình ảnh và âm
              thanh. Chủ đề vẫn cần được bổ sung media và vượt qua kiểm tra chất
              lượng (Publication Gate) trước khi học viên có thể học.
            </div>

            {/* Checkboxes for Commitments */}
            <div className="space-y-2.5 pt-2 border-t border-border/60">
              <label className="flex items-start gap-2.5 cursor-pointer text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  id="confirm-source-rights-checkbox"
                  className="mt-0.5 size-4 rounded border-border"
                  checked={confirmSourceRights}
                  onChange={(e) => setConfirmSourceRights(e.target.checked)}
                />
                <span>
                  Tôi cam kết nội dung trên là tự biên soạn (Self-authored) và
                  tuân thủ chính sách bản quyền VocaStep.
                </span>
              </label>

              <label className="flex items-start gap-2.5 cursor-pointer text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  id="confirm-cefr-checkbox"
                  className="mt-0.5 size-4 rounded border-border"
                  checked={confirmCefr}
                  onChange={(e) => setConfirmCefr(e.target.checked)}
                />
                <span>
                  Tôi xác nhận các từ vựng đúng cấp độ CEFR và các trường dữ
                  liệu đã được đối soát chính xác.
                </span>
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-border/50">
            <Button
              variant="outline"
              size="sm"
              className="text-xs"
              disabled={isCommitting}
              onClick={() => setIsCommitModalOpen(false)}
            >
              Hủy bỏ
            </Button>

            <Button
              className={`${primaryButton} text-xs gap-1.5`}
              disabled={!confirmSourceRights || !confirmCefr || isCommitting}
              onClick={handleExecuteCommit}
            >
              {isCommitting ? (
                <>
                  <RefreshCw className="size-3.5 animate-spin" />
                  <span>Đang ghi dữ liệu...</span>
                </>
              ) : (
                <span>Xác nhận & Nạp dữ liệu</span>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* STEP 4: Batch Execution Results & Status */}
      {activeStep === 4 && (batchView || actionResult) && (
        <div className="space-y-6">
          {Boolean(retryError) && (
            <div className="space-y-3">
              <AdminErrorDisplay error={retryError} />
            </div>
          )}

          {/* Result Status Banner */}
          {batchView?.status === 'SUCCEEDED' ? (
            <Alert className="border-emerald-500/40 bg-emerald-50/70 text-emerald-950 dark:bg-emerald-950/20 dark:text-emerald-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="size-6 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <h3 className="text-base font-bold">
                      Nhập dữ liệu thành công hoàn toàn!
                    </h3>
                    <p className="text-xs text-emerald-800 dark:text-emerald-300">
                      Mọi dòng được chọn đã được chuyển hóa thành các bản ghi
                      DRAFT trong hệ thống.
                    </p>
                  </div>
                </div>
                <Badge className="bg-emerald-600 text-white font-mono">
                  SUCCEEDED
                </Badge>
              </div>
            </Alert>
          ) : batchView?.status === 'PARTIAL_FAILED' ? (
            <Alert className="border-amber-500/40 bg-amber-50/70 text-amber-950 dark:bg-amber-950/20 dark:text-amber-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <AlertTriangle className="size-6 text-amber-600 dark:text-amber-400" />
                  <div>
                    <h3 className="text-base font-bold">
                      Nhập dữ liệu thành công một phần (Partial Success)
                    </h3>
                    <p className="text-xs text-amber-800 dark:text-amber-300">
                      Một số dòng đã lưu thành công, các dòng lỗi tạm thời có
                      thể được thử lại bên dưới.
                    </p>
                  </div>
                </div>
                <Badge className="bg-amber-600 text-white font-mono">
                  PARTIAL_FAILED
                </Badge>
              </div>
            </Alert>
          ) : batchView?.status === 'RUNNING' ? (
            <Alert className="border-primary/40 bg-primary/10 text-primary">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <RefreshCw className="size-6 animate-spin text-primary" />
                  <div>
                    <h3 className="text-base font-bold">
                      Đang xử lý lô dữ liệu trên máy chủ...
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Hệ thống đang tiến hành cam kết các dòng từ vựng. Bấm
                      &quot;Làm mới trạng thái&quot; để theo dõi tiến độ.
                    </p>
                  </div>
                </div>
                <Badge
                  variant="outline"
                  className="border-primary text-primary font-mono"
                >
                  RUNNING
                </Badge>
              </div>
            </Alert>
          ) : (
            <Alert className="border-destructive/40 bg-destructive/10 text-destructive">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <XCircle className="size-6 text-destructive" />
                  <div>
                    <h3 className="text-base font-bold">Lô xử lý thất bại</h3>
                    <p className="text-xs opacity-90">
                      Gặp lỗi trong quá trình ghi dữ liệu dòng. Xem chi tiết
                      chẩn đoán bên dưới.
                    </p>
                  </div>
                </div>
                <Badge variant="destructive" className="font-mono">
                  FAILED
                </Badge>
              </div>
            </Alert>
          )}

          {/* Counters Grid */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Card className="rounded-2xl border-border/80 bg-surface p-4 shadow-xs">
              <span className="text-xs font-medium text-text-muted">
                Tổng số dòng
              </span>
              <p className="text-2xl font-black text-foreground mt-1">
                {batchView?.counts.totalRows ?? 0}
              </p>
            </Card>

            <Card className="rounded-2xl border-emerald-500/30 bg-emerald-50/50 p-4 shadow-xs dark:bg-emerald-950/20">
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                Đã tạo DRAFT
              </span>
              <p className="text-2xl font-black text-emerald-700 dark:text-emerald-400 mt-1">
                {batchView?.counts.COMMITTED_DRAFT ?? 0}
              </p>
            </Card>

            <Card className="rounded-2xl border-indigo-500/30 bg-indigo-50/50 p-4 shadow-xs dark:bg-indigo-950/20">
              <span className="text-xs font-medium text-indigo-700 dark:text-indigo-400">
                Đã tái sử dụng
              </span>
              <p className="text-2xl font-black text-indigo-700 dark:text-indigo-400 mt-1">
                {batchView?.counts.REUSED ?? 0}
              </p>
            </Card>

            <Card className="rounded-2xl border-border/80 bg-surface p-4 shadow-xs">
              <span className="text-xs font-medium text-text-muted">
                Đã bỏ qua
              </span>
              <p className="text-2xl font-black text-foreground mt-1">
                {batchView?.counts.SKIPPED ?? 0}
              </p>
            </Card>

            <Card className="rounded-2xl border-destructive/30 bg-destructive/10 p-4 shadow-xs">
              <span className="text-xs font-medium text-destructive">
                Thất bại
              </span>
              <p className="text-2xl font-black text-destructive mt-1">
                {batchView?.counts.FAILED ?? 0}
              </p>
            </Card>
          </div>

          {/* Action Results Table */}
          {actionResult &&
            actionResult.rows &&
            actionResult.rows.length > 0 && (
              <Card className="overflow-hidden rounded-2xl border-border/80 bg-surface shadow-xs">
                <div className="border-b border-border/60 bg-muted/30 p-4 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-foreground">
                    Bảng kết quả từng dòng ({actionResult.rows.length} dòng)
                  </h3>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 text-xs font-medium gap-1.5"
                    disabled={isRefreshingBatch}
                    onClick={handleRefreshBatch}
                  >
                    <RefreshCw
                      className={`size-3.5 ${isRefreshingBatch ? 'animate-spin' : ''}`}
                    />
                    <span>Làm mới trạng thái</span>
                  </Button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead className="border-b border-border/60 bg-muted/40 font-semibold text-text-muted">
                      <tr>
                        <th className="p-3 w-12 text-center">#</th>
                        <th className="p-3 w-36">Trạng thái kết quả</th>
                        <th className="p-3">Thông tin bản ghi / Chẩn đoán</th>
                        <th className="p-3 w-28 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/40">
                      {actionResult.rows.map((row) => (
                        <tr key={row.id} className="hover:bg-muted/20">
                          <td className="p-3 text-center font-mono font-medium text-text-muted">
                            {row.rowNumber}
                          </td>

                          <td className="p-3">
                            {row.status === 'COMMITTED_DRAFT' ? (
                              <Badge className="bg-emerald-600 text-white text-[10px]">
                                COMMITTED_DRAFT
                              </Badge>
                            ) : row.status === 'REUSED' ? (
                              <Badge className="bg-indigo-600 text-white text-[10px]">
                                REUSED
                              </Badge>
                            ) : row.status === 'SKIPPED' ? (
                              <Badge
                                variant="secondary"
                                className="text-[10px]"
                              >
                                SKIPPED
                              </Badge>
                            ) : (
                              <Badge
                                variant="destructive"
                                className="text-[10px]"
                              >
                                FAILED
                              </Badge>
                            )}
                          </td>

                          <td className="p-3">
                            {row.result && (
                              <div className="space-y-0.5 text-[11px] text-text-muted font-mono">
                                {row.result.entryId && (
                                  <div>
                                    Entry ID:{' '}
                                    <span className="text-foreground">
                                      {row.result.entryId}
                                    </span>
                                    {row.result.entryCreated && (
                                      <Badge
                                        variant="outline"
                                        className="ml-2 text-[9px] text-emerald-600"
                                      >
                                        mới tạo
                                      </Badge>
                                    )}
                                  </div>
                                )}
                                {row.result.senseId && (
                                  <div>
                                    Sense ID:{' '}
                                    <span className="text-foreground">
                                      {row.result.senseId}
                                    </span>
                                  </div>
                                )}
                              </div>
                            )}

                            {row.diagnostics && row.diagnostics.length > 0 && (
                              <div className="space-y-1 mt-1">
                                {row.diagnostics.map((diag, i) => (
                                  <div
                                    key={i}
                                    className={`text-[11px] flex items-center gap-1 font-medium ${
                                      diag.severity === 'ERROR'
                                        ? 'text-destructive'
                                        : 'text-amber-700 dark:text-amber-400'
                                    }`}
                                  >
                                    {diag.severity === 'ERROR' ? (
                                      <XCircle className="size-3 shrink-0 text-destructive" />
                                    ) : (
                                      <AlertTriangle className="size-3 shrink-0 text-amber-600" />
                                    )}
                                    <span>
                                      {diag.field && (
                                        <code className="font-mono text-[10px] mr-1 text-muted-foreground">
                                          [{diag.field}]
                                        </code>
                                      )}
                                      <code className="font-mono">
                                        [{diag.code}]
                                      </code>{' '}
                                      {diag.message}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </td>

                          <td className="p-3 text-right">
                            {row.status === 'FAILED' && row.retryable && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-[11px] font-medium"
                                disabled={retryingRowId === row.id}
                                onClick={() => handleRetryRow(row.id)}
                              >
                                {retryingRowId === row.id ? (
                                  <RefreshCw className="size-3 animate-spin" />
                                ) : (
                                  <span>Thử lại</span>
                                )}
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}

          {/* Action Links */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border/60 pt-4">
            <Button
              className={`${secondaryButton} gap-2`}
              onClick={handleReset}
            >
              <RotateCcw className="size-4" />
              <span>Nhập lô từ vựng khác</span>
            </Button>

            {batchView?.topicId && (
              <Link
                className={`${primaryButton} gap-2`}
                href={`/admin/content/topics/${batchView.topicId}`}
              >
                <span>Mở chủ đề trong Content Studio</span>
                <ArrowRight className="size-4" />
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function AdminErrorDisplay({ error }: { error: unknown }) {
  const formatted = translateAdminError(error);

  return (
    <Alert className="border-destructive/40 bg-destructive/10 text-destructive">
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="size-4 shrink-0 mt-0.5" />
        <div className="text-xs space-y-1">
          <div className="font-bold text-sm">{formatted.title}</div>
          <p>{formatted.summary}</p>
          {formatted.reasons.length > 0 && (
            <ul className="list-disc pl-4 space-y-0.5 mt-1">
              {formatted.reasons.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Alert>
  );
}
