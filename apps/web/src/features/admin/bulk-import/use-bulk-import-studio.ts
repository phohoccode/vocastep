'use client';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { adminApi } from '@/lib/admin-api';
import { adminImportApi } from '@/lib/admin-import-api';
import { ApiClientError } from '@/lib/api-client';
import type { AdminTopic } from '@/lib/admin-types';
import type { CefrCode } from '@/lib/types';
import { generateSlug } from '../admin-errors';
import type {
  CommitImportInput,
  ImportActionResult,
  ImportBatchCreatedResult,
  ImportBatchView,
  ImportFormatType,
  ImportPersistedRow,
  ImportPreviewResult,
  ImportPreviewRow,
  ImportTargetType,
  PreviewImportInput,
  RowFilterType,
} from './types';
import {
  buildImportPreviewPayload,
  initializeImportDecisions,
  filterImportRows,
  paginateImportRows,
  getImportDecisionStats,
  buildImportDecisions,
  toImportActionRows,
  formatBytes,
  MAX_SOURCE_BYTES,
  MAX_COMMIT_DECISIONS,
  PAGE_SIZE,
  type ImportRow,
} from './import-logic';
import { loadAllImportRows } from './import-rows';
import { SAMPLE_CSV_TEMPLATE, SAMPLE_JSON_TEMPLATE } from './mock-data';
import { addTrackedBatch } from '../batches/batch-tracker';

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

export function useBulkImportStudio() {
  const { session } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isSubmittingRef = useRef(false);

  // Authenticated API runner
  const callAdmin = useCallback(
    <T>(operation: (token: string) => Promise<T>) =>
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
        adminApi.allTopics(token, { status: 'DRAFT' }),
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
  const buildPreviewPayload = (): PreviewImportInput =>
    buildImportPreviewPayload({
      format,
      targetType,
      sourceText,
      selectedTopicId,
      newTopicTitle,
      newTopicSlug,
      newTopicDesc,
      newTopicLevel,
      provider,
      attribution,
    });

  // Helper to initialize decisions for a list of rows
  const initializeRowDecisions = (rows: ImportRow[]) => {
    setRowDecisions((prev) => initializeImportDecisions(prev, rows));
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
      const allRows = await loadAllImportRows(callAdmin, currentBatchId!);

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
  const filteredRows = useMemo(
    () => filterImportRows(activeRows, statusFilter),
    [activeRows, statusFilter],
  );

  // Paginated slice for current page
  const totalFilteredCount = filteredRows.length;
  const totalPages = Math.max(1, Math.ceil(totalFilteredCount / PAGE_SIZE));
  const paginatedRows = useMemo(
    () => paginateImportRows(filteredRows, currentPage),
    [filteredRows, currentPage],
  );

  // Decision breakdown counts calculated across ALL rows
  const decisionStats = useMemo(
    () => getImportDecisionStats(activeRows, rowDecisions),
    [activeRows, rowDecisions],
  );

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
        addTrackedBatch(batch.batchId, {
          topicTitle:
            targetType === 'NEW_TOPIC' ? newTopicTitle : selectedTopicId,
          topicId:
            targetType === 'EXISTING_TOPIC' ? selectedTopicId : undefined,
          totalRows: batch.summary.total,
        });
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
        const collected = await loadAllImportRows(callAdmin, currentBatchId!);
        allServerRows = collected;
        setStagedRows(collected);
      }

      // 3. Map user decisions to server row IDs for ALL rows
      const commitDecisions = buildImportDecisions(allServerRows, rowDecisions);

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
          const allResultRows = await loadAllImportRows(
            callAdmin,
            currentBatchId!,
          );
          resultRows = toImportActionRows(allResultRows);
        } catch {
          // Fall back to commitRes.data.rows
        }
      }

      setActionResult({
        ...commitRes.data,
        rows: resultRows,
      });
      setBatchView(commitRes.data);
      addTrackedBatch(commitRes.data.batchId, {
        topicId: commitRes.data.topicId ?? undefined,
        totalRows: commitRes.data.counts?.totalRows,
      });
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
        const collected = await loadAllImportRows(callAdmin, batch.batchId);

        setActionResult({
          ...batch,
          rows: toImportActionRows(collected),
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

      const allRows = await loadAllImportRows(callAdmin, batchId);

      setActionResult({
        ...batchRes.data,
        rows: toImportActionRows(allRows),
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

  return {
    fileInputRef,
    draftTopics,
    loadingTopics,
    activeStep,
    setActiveStep,
    format,
    setFormat,
    targetType,
    setTargetType,
    selectedTopicId,
    setSelectedTopicId,
    newTopicTitle,
    newTopicSlug,
    setNewTopicSlug,
    newTopicLevel,
    setNewTopicLevel,
    newTopicDesc,
    setNewTopicDesc,
    provider,
    setProvider,
    attribution,
    setAttribution,
    sourceText,
    setSourceText,
    fileName,
    setFileName,
    fileSize,
    setFileSize,
    inputError,
    setInputError,
    previewData,
    previewError,
    isPreviewing,
    statusFilter,
    setStatusFilter,
    currentPage,
    setCurrentPage,
    isLoadingPages,
    stagingError,
    rowDecisions,
    setRowDecisions,
    confirmSourceRights,
    setConfirmSourceRights,
    confirmCefr,
    setConfirmCefr,
    isCommitModalOpen,
    setIsCommitModalOpen,
    isCommitting,
    commitError,
    setCommitError,
    batchView,
    actionResult,
    retryingRowId,
    retryError,
    isRefreshingBatch,
    lostResponseOp,
    isReconciling,
    reconcileMessage,
    handleSelectExistingTopic,
    handleTitleChange,
    handleFileChange,
    handleLoadSample,
    handleRunPreview,
    handleLoadAllStagedRows,
    activeRows,
    totalFilteredCount,
    totalPages,
    paginatedRows,
    decisionStats,
    handleExecuteCommit,
    handleReconcileStatus,
    handleReplayPendingCommit,
    handleDismissPendingOp,
    handleRetryRow,
    handleRefreshBatch,
    handleReset,
  };
}
