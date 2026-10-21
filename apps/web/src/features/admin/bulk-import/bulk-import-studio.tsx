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
  ImportBatchView,
  ImportDecisionInput,
  ImportFormatType,
  ImportPreviewResult,
  ImportTargetType,
  PreviewImportInput,
  RowFilterType,
} from './types';
import {
  SAMPLE_CSV_TEMPLATE,
  SAMPLE_JSON_TEMPLATE,
} from './mock-data';

const MAX_SOURCE_BYTES = 2 * 1024 * 1024; // 2 MiB limit
const MAX_DATA_ROWS = 1000;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  // Fallback RFC4122 v4 UUID
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function BulkImportStudio() {
  const { session } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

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
  const [batchId, setBatchId] = useState<string | null>(null);
  const [batchView, setBatchView] = useState<ImportBatchView | null>(null);
  const [actionResult, setActionResult] = useState<ImportActionResult | null>(
    null,
  );
  const [retryingRowId, setRetryingRowId] = useState<string | null>(null);
  const [retryError, setRetryError] = useState<unknown>(null);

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
      const text = String(event.target?.result ?? '');
      setSourceText(text);
    };
    reader.onerror = () => {
      setInputError('Không thể đọc tệp. Vui lòng thử lại.');
    };
    reader.readAsText(file, 'utf-8');
  };

  // Load built-in sample template
  const handleLoadSample = () => {
    setInputError(null);
    if (format === 'CSV') {
      setSourceText(SAMPLE_CSV_TEMPLATE);
      setFileName('mau_tu_vung_vocastep.csv');
      setFileSize(new Blob([SAMPLE_CSV_TEMPLATE]).size);
    } else {
      setSourceText(SAMPLE_JSON_TEMPLATE);
      setFileName('mau_tu_vung_vocastep.json');
      setFileSize(new Blob([SAMPLE_JSON_TEMPLATE]).size);
    }
  };

  // Build Preview Payload
  const buildPreviewPayload = (): PreviewImportInput => {
    let parsedInput: {
      format: 'CSV' | 'JSON';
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

  // Run Preview Request (POST /admin/content-imports/preview)
  const handleRunPreview = async () => {
    setInputError(null);
    setPreviewError(null);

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

      // Initialize default decisions for preview rows
      const decisions: Record<
        number,
        { action: 'CREATE' | 'REUSE' | 'SKIP'; reason?: string }
      > = {};

      for (const row of res.data.rows) {
        if (row.status === 'INVALID') {
          // Invalid rows cannot be committed; default to SKIP
          decisions[row.rowNumber] = {
            action: 'SKIP',
            reason: 'Dòng có lỗi xác thực',
          };
        } else if (
          row.existing &&
          row.existing.senseIds &&
          row.existing.senseIds.length > 0
        ) {
          // Existing sense: default to REUSE
          decisions[row.rowNumber] = { action: 'REUSE' };
        } else {
          // Ready or existing entry without sense: default to CREATE
          decisions[row.rowNumber] = { action: 'CREATE' };
        }
      }

      setRowDecisions(decisions);
      setActiveStep(2);
    } catch (err) {
      setPreviewError(err);
    } finally {
      setIsPreviewing(false);
    }
  };

  // Filter preview rows
  const filteredRows = useMemo(() => {
    if (!previewData) return [];
    switch (statusFilter) {
      case 'READY':
        return previewData.rows.filter((r) => r.status === 'READY');
      case 'NEEDS_REVIEW':
        return previewData.rows.filter((r) => r.status === 'NEEDS_REVIEW');
      case 'INVALID':
        return previewData.rows.filter((r) => r.status === 'INVALID');
      case 'DUPLICATE':
        return previewData.rows.filter((r) =>
          r.diagnostics.some((d) =>
            ['DUPLICATE_IN_FILE', 'SENSE_EXISTS', 'ENTRY_EXISTS'].includes(
              d.code,
            ),
          ),
        );
      case 'ALL':
      default:
        return previewData.rows;
    }
  }, [previewData, statusFilter]);

  // Decision breakdown counts
  const decisionStats = useMemo(() => {
    if (!previewData) return { create: 0, reuse: 0, skip: 0, invalidCount: 0 };
    let create = 0;
    let reuse = 0;
    let skip = 0;
    let invalidCount = 0;

    for (const row of previewData.rows) {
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
  }, [previewData, rowDecisions]);

  // Execute Commit Flow: Create Batch -> Commit Batch
  const handleExecuteCommit = async () => {
    if (!previewData) return;
    setCommitError(null);
    setIsCommitting(true);

    try {
      const payload = buildPreviewPayload();

      // 1. Create persisted batch (POST /admin/content-imports with Idempotency-Key)
      const createKey = generateUuid();
      const createRes = await callAdmin((token) =>
        adminImportApi.create(token, payload, createKey),
      );

      const batch = createRes.data;
      setBatchId(batch.batchId);

      // Map user decisions to server row IDs
      const commitDecisions: ImportDecisionInput[] = [];

      for (const serverRow of batch.rows) {
        const userDecision = rowDecisions[serverRow.rowNumber] ?? {
          action: serverRow.status === 'INVALID' ? 'SKIP' : 'CREATE',
        };

        if (serverRow.status === 'INVALID' || userDecision.action === 'SKIP') {
          commitDecisions.push({
            rowId: serverRow.id,
            action: 'SKIP',
            reason: userDecision.reason || 'Bỏ qua dòng này',
          });
          continue;
        }

        // Get confirmed fields from candidate
        const confirmedFields = Object.keys(serverRow.candidate);

        if (userDecision.action === 'REUSE') {
          commitDecisions.push({
            rowId: serverRow.id,
            action: 'REUSE',
            entryId: serverRow.existing?.entryId,
            senseId: serverRow.existing?.senseIds[0],
            confirmSourceRights: true,
            confirmCefr: true,
            confirmedFields,
          });
        } else {
          commitDecisions.push({
            rowId: serverRow.id,
            action: 'CREATE',
            entryId: serverRow.existing?.entryId, // optional entryId if entry exists
            confirmSourceRights: true,
            confirmCefr: true,
            confirmedFields,
          });
        }
      }

      // 2. Commit batch decisions (POST /admin/content-imports/:id/commit with Idempotency-Key)
      const commitKey = generateUuid();
      const commitInput: CommitImportInput = {
        expectedRevision: batch.revision,
        previewHash: batch.previewHash,
        decisions: commitDecisions,
      };

      const commitRes = await callAdmin((token) =>
        adminImportApi.commit(token, batch.batchId, commitInput, commitKey),
      );

      setActionResult(commitRes.data);
      setBatchView(commitRes.data);
      setIsCommitModalOpen(false);
      setActiveStep(4);
    } catch (err) {
      setCommitError(err);
    } finally {
      setIsCommitting(false);
    }
  };

  // Retry failed row (POST /admin/content-imports/:id/retry)
  const handleRetryRow = async (rowId: string) => {
    if (!batchId || !batchView) return;
    setRetryError(null);
    setRetryingRowId(rowId);

    try {
      const retryKey = generateUuid();
      const res = await callAdmin((token) =>
        adminImportApi.retry(
          token,
          batchId,
          {
            expectedRevision: batchView.revision,
            rowIds: [rowId],
          },
          retryKey,
        ),
      );

      setActionResult(res.data);
      setBatchView(res.data);
    } catch (err) {
      setRetryError(err);
    } finally {
      setRetryingRowId(null);
    }
  };

  // Refresh batch status (GET /admin/content-imports/:id)
  const handleRefreshBatch = async () => {
    if (!batchId) return;
    try {
      const res = await callAdmin((token) => adminImportApi.get(token, batchId));
      setBatchView(res.data);
    } catch (err) {
      setRetryError(err);
    }
  };

  // Reset form to start a new batch
  const handleReset = () => {
    setActiveStep(1);
    setSourceText('');
    setFileName('');
    setFileSize(0);
    setInputError(null);
    setPreviewData(null);
    setPreviewError(null);
    setRowDecisions({});
    setBatchId(null);
    setBatchView(null);
    setActionResult(null);
    setConfirmSourceRights(false);
    setConfirmCefr(false);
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
            { step: 1, label: '1. Nguồn & Chủ đề' },
            { step: 2, label: '2. Xem trước & Xác thực' },
            { step: 3, label: '3. Cam kết & Xác nhận' },
            { step: 4, label: '4. Kết quả xử lý' },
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
                      : 'border-border/40 bg-surface/40 text-text-muted'
                }`}
              >
                <div
                  className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    isCurrent
                      ? 'bg-primary text-primary-foreground'
                      : isCompleted
                        ? 'bg-emerald-600 text-white'
                        : 'bg-muted text-text-muted'
                  }`}
                >
                  {isCompleted ? '✓' : item.step}
                </div>
                <span className="truncate">{item.label}</span>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* STEP 1: Select Source, Format, Target & Source Declaration */}
      {activeStep === 1 && (
        <div className="space-y-6">
          {inputError && (
            <Alert className="border-destructive/40 bg-destructive/10 text-destructive">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="size-4 shrink-0 mt-0.5" />
                <div className="text-sm">
                  <strong>Không thể tiếp tục: </strong>
                  {inputError}
                </div>
              </div>
            </Alert>
          )}

          {Boolean(previewError) && (
            <div className="space-y-3">
              <AdminErrorDisplay error={previewError} />
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-3">
            {/* Left 2 Cols: File Upload & Content Area */}
            <div className="space-y-6 lg:col-span-2">
              <Card className="space-y-5 rounded-2xl border-border/80 bg-surface p-5 shadow-xs sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/40 pb-4">
                  <div>
                    <h2 className="text-base font-bold text-foreground sm:text-lg">
                      Định dạng & Tệp dữ liệu nguồn
                    </h2>
                    <p className="text-xs text-text-muted">
                      Hỗ trợ tối đa {MAX_DATA_ROWS} dòng dữ liệu, tệp UTF-8 không vượt quá
                      2 MiB.
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 rounded-lg border border-border/80 bg-muted/30 p-1">
                    <Button
                      size="sm"
                      variant={format === 'CSV' ? 'default' : 'ghost'}
                      className="h-8 gap-1.5 text-xs font-medium"
                      onClick={() => setFormat('CSV')}
                    >
                      <FileSpreadsheet className="size-3.5" />
                      <span>Bảng tính CSV (.csv)</span>
                    </Button>
                    <Button
                      size="sm"
                      variant={format === 'JSON' ? 'default' : 'ghost'}
                      className="h-8 gap-1.5 text-xs font-medium"
                      onClick={() => setFormat('JSON')}
                    >
                      <FileText className="size-3.5" />
                      <span>Cấu trúc JSON (.json)</span>
                    </Button>
                  </div>
                </div>

                {/* Upload Drag & Drop / File Input Box */}
                <div className="space-y-3">
                  <div
                    className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-border/80 bg-muted/20 p-6 text-center transition-colors hover:border-primary/50 sm:p-8"
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const file = e.dataTransfer.files?.[0];
                      if (file && fileInputRef.current) {
                        const dt = new DataTransfer();
                        dt.items.add(file);
                        fileInputRef.current.files = dt.files;
                        handleFileChange({
                          target: fileInputRef.current,
                        } as unknown as React.ChangeEvent<HTMLInputElement>);
                      }
                    }}
                  >
                    <UploadCloud className="size-10 text-primary/80 mb-2" />
                    <p className="text-sm font-semibold text-foreground">
                      Kéo thả tệp {format} vào đây hoặc bấm để chọn tệp
                    </p>
                    <p className="text-xs text-text-muted mt-1">
                      {format === 'CSV'
                        ? 'Chấp nhận file .csv định dạng UTF-8, có dấu hoặc không dấu'
                        : 'Chấp nhận file .json chứa mảng đối tượng từ vựng'}
                    </p>

                    <input
                      ref={fileInputRef}
                      type="file"
                      id="bulk-import-file-input"
                      accept={format === 'CSV' ? '.csv,text/csv' : '.json,application/json'}
                      className="hidden"
                      onChange={handleFileChange}
                    />

                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      <Button
                        type="button"
                        className={`${secondaryButton} h-8 text-xs font-medium`}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Upload className="size-3.5 mr-1.5" />
                        <span>Chọn tệp từ thiết bị</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className="h-8 text-xs font-medium"
                        onClick={handleLoadSample}
                      >
                        <span>Nạp dữ liệu mẫu thử nghiệm</span>
                      </Button>
                    </div>
                  </div>

                  {fileName && (
                    <div className="flex items-center justify-between rounded-xl border border-border/70 bg-surface/80 p-3 text-xs">
                      <div className="flex items-center gap-2">
                        <FileSpreadsheet className="size-4 text-primary" />
                        <span className="font-semibold text-foreground">
                          {fileName}
                        </span>
                        <span className="text-text-muted">
                          ({formatBytes(fileSize)})
                        </span>
                      </div>
                      <Badge variant="outline" className="text-[10px]">
                        Đã sẵn sàng đọc
                      </Badge>
                    </div>
                  )}
                </div>

                {/* Direct Text Input / Code View */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="source-text-input" className="text-xs font-semibold">
                      Nội dung thô ({format})
                    </Label>
                    <span className="text-[11px] text-text-muted">
                      Có thể chỉnh sửa hoặc dán trực tiếp nội dung bên dưới
                    </span>
                  </div>
                  <Textarea
                    id="source-text-input"
                    className="min-h-[160px] font-mono text-xs leading-relaxed"
                    placeholder={
                      format === 'CSV'
                        ? 'headword,meaningVi,cefrLevel,ipa,partOfSpeech\napple,quả táo,A1,/ˈæp.əl/,noun'
                        : '[\n  {\n    "headword": "apple",\n    "meaningVi": "quả táo",\n    "cefrLevel": "A1"\n  }\n]'
                    }
                    value={sourceText}
                    onChange={(e) => {
                      setSourceText(e.target.value);
                      setFileSize(new Blob([e.target.value]).size);
                    }}
                  />
                </div>

                {/* Allowed Headers Guide */}
                <div className="rounded-xl border border-border/60 bg-muted/20 p-4 text-xs space-y-2">
                  <div className="font-semibold text-foreground flex items-center gap-1.5">
                    <Info className="size-3.5 text-primary" />
                    <span>Cột được hỗ trợ theo hợp đồng hệ thống (Tối đa 9 cột):</span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2 text-text-muted">
                    <div>
                      <strong className="text-foreground">Cột bắt buộc: </strong>
                      <code className="text-primary font-mono font-semibold">
                        headword, meaningVi, cefrLevel
                      </code>
                    </div>
                    <div>
                      <strong className="text-foreground">Cột tùy chọn: </strong>
                      <code className="font-mono">
                        ipa, partOfSpeech, definitionEn, exampleSentence,
                        exampleTranslationVi, clientRowId
                      </code>
                    </div>
                  </div>
                </div>
              </Card>
            </div>

            {/* Right Col: Target Topic & Source Declaration */}
            <div className="space-y-6">
              {/* Target Topic Selection Card */}
              <Card className="space-y-4 rounded-2xl border-border/80 bg-surface p-5 shadow-xs">
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <FolderOpen className="size-4 text-primary" />
                  <span>Chủ đề tiếp nhận</span>
                </h3>

                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant={targetType === 'NEW_TOPIC' ? 'default' : 'outline'}
                      className="h-8 text-xs"
                      onClick={() => setTargetType('NEW_TOPIC')}
                    >
                      <FolderPlus className="size-3.5 mr-1" />
                      <span>Tạo chủ đề mới</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={targetType === 'EXISTING_TOPIC' ? 'default' : 'outline'}
                      className="h-8 text-xs"
                      onClick={handleSelectExistingTopic}
                    >
                      <FolderOpen className="size-3.5 mr-1" />
                      <span>Chủ đề có sẵn</span>
                    </Button>
                  </div>

                  {targetType === 'NEW_TOPIC' ? (
                    <div className="space-y-3 pt-2">
                      <div className="space-y-1">
                        <Label htmlFor="new-topic-title" className="text-xs">
                          Tên chủ đề *
                        </Label>
                        <Input
                          id="new-topic-title"
                          className={inputClass}
                          value={newTopicTitle}
                          onChange={(e) => handleTitleChange(e.target.value)}
                          placeholder="VD: Động vật quen thuộc"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="new-topic-slug" className="text-xs">
                          Slug định danh *
                        </Label>
                        <Input
                          id="new-topic-slug"
                          className={`${inputClass} font-mono text-xs`}
                          value={newTopicSlug}
                          onChange={(e) => setNewTopicSlug(e.target.value)}
                          placeholder="VD: dong-vat-quen-thuoc"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="new-topic-cefr" className="text-xs">
                          Cấp độ CEFR mục tiêu *
                        </Label>
                        <NativeSelect
                          id="new-topic-cefr"
                          value={newTopicLevel}
                          onChange={(e) =>
                            setNewTopicLevel(e.target.value as CefrCode)
                          }
                        >
                          {CEFR_CODES.map((code) => (
                            <option key={code} value={code}>
                              {code}
                            </option>
                          ))}
                        </NativeSelect>
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="new-topic-desc" className="text-xs">
                          Mô tả chủ đề
                        </Label>
                        <Textarea
                          id="new-topic-desc"
                          className="text-xs min-h-[60px]"
                          value={newTopicDesc}
                          onChange={(e) => setNewTopicDesc(e.target.value)}
                          placeholder="Mô tả nội dung chủ đề..."
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2 pt-2">
                      <Label htmlFor="select-existing-topic" className="text-xs">
                        Chọn chủ đề DRAFT *
                      </Label>
                      {loadingTopics ? (
                        <p className="text-xs text-text-muted">
                          Đang tải danh sách chủ đề...
                        </p>
                      ) : draftTopics.length === 0 ? (
                        <p className="text-xs text-amber-600">
                          Chưa có chủ đề nào ở trạng thái DRAFT. Vui lòng chọn
                          &quot;Tạo chủ đề mới&quot;.
                        </p>
                      ) : (
                        <NativeSelect
                          id="select-existing-topic"
                          value={selectedTopicId}
                          onChange={(e) => setSelectedTopicId(e.target.value)}
                        >
                          {draftTopics.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.title} ({t.cefrLevel} — {t.slug})
                            </option>
                          ))}
                        </NativeSelect>
                      )}
                    </div>
                  )}
                </div>
              </Card>

              {/* Source & Rights Declaration Card */}
              <Card className="space-y-4 rounded-2xl border-border/80 bg-surface p-5 shadow-xs">
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <ShieldCheck className="size-4 text-emerald-600" />
                  <span>Khai báo bản quyền</span>
                </h3>

                <div className="space-y-3 text-xs">
                  <div className="space-y-1">
                    <Label className="text-xs">Loại nguồn</Label>
                    <div className="flex items-center gap-2 rounded-lg border border-border/80 bg-muted/30 p-2 font-medium">
                      <Badge variant="secondary" className="text-[11px]">
                        SELF_AUTHORED
                      </Badge>
                      <span className="text-text-muted">
                        Tự biên soạn nội bộ
                      </span>
                    </div>
                    <p className="text-[11px] text-text-muted mt-1">
                      Hệ thống hiện tại chỉ chấp nhận nội dung tự biên soạn theo
                      chính sách VocaStep.
                    </p>
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="source-provider-input" className="text-xs">
                      Tác giả / Đơn vị cung cấp *
                    </Label>
                    <Input
                      id="source-provider-input"
                      className={inputClass}
                      value={provider}
                      onChange={(e) => setProvider(e.target.value)}
                      placeholder="VD: VocaStep Content Team"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="source-attribution-input" className="text-xs">
                      Ghi chú nguồn / Attribution (Tùy chọn)
                    </Label>
                    <Input
                      id="source-attribution-input"
                      className={inputClass}
                      value={attribution}
                      onChange={(e) => setAttribution(e.target.value)}
                      placeholder="VD: Biên soạn nội bộ theo Cambridge Vocabulary Profile"
                    />
                  </div>
                </div>
              </Card>

              {/* Action Button: Run Preview */}
              <Button
                type="button"
                className={`${primaryButton} w-full h-11 text-sm font-semibold shadow-sm`}
                disabled={isPreviewing}
                onClick={handleRunPreview}
              >
                {isPreviewing ? (
                  <>
                    <RefreshCw className="size-4 mr-2 animate-spin" />
                    <span>Đang kiểm tra & xem trước...</span>
                  </>
                ) : (
                  <>
                    <span>Kiểm tra xem trước</span>
                    <ArrowRight className="size-4 ml-2" />
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: Preview & Validation Feedback */}
      {activeStep === 2 && previewData && (
        <div className="space-y-6">
          {/* Top Summary Cards */}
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

          {/* Validation Banner */}
          {previewData.summary.invalid > 0 ? (
            <Alert className="border-destructive/40 bg-destructive/10 text-destructive">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="size-5 shrink-0 mt-0.5" />
                <div className="text-sm space-y-1">
                  <strong>Phát hiện {previewData.summary.invalid} dòng có lỗi chặn nạp: </strong>
                  <p className="text-xs leading-relaxed text-destructive/90">
                    Theo quy định máy chủ, các dòng có lỗi sẽ không thể tạo
                    hoặc tái sử dụng trong lượt này (tự động bỏ qua). Nếu muốn
                    nạp đầy đủ, vui lòng chỉnh sửa lại tệp nguồn và chạy lại
                    &quot;Kiểm tra xem trước&quot;.
                  </p>
                </div>
              </div>
            </Alert>
          ) : (
            <Alert className="border-emerald-500/40 bg-emerald-50/60 text-emerald-900 dark:bg-emerald-950/20 dark:text-emerald-200">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span className="text-sm font-semibold">
                  Xem trước hoàn tất: Tất cả dữ liệu đều hợp lệ và sẵn sàng commit.
                </span>
              </div>
            </Alert>
          )}

          {/* Filter Pills Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'ALL', label: `Tất cả (${previewData.rows.length})` },
                { id: 'READY', label: `Hợp lệ (${previewData.summary.valid})` },
                {
                  id: 'NEEDS_REVIEW',
                  label: `Cần xem xét (${previewData.rows.filter((r) => r.status === 'NEEDS_REVIEW').length})`,
                },
                { id: 'INVALID', label: `Lỗi (${previewData.summary.invalid})` },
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
                  onClick={() => setStatusFilter(pill.id as RowFilterType)}
                >
                  {pill.label}
                </Button>
              ))}
            </div>

            {previewData.truncated && (
              <Badge variant="outline" className="text-xs text-amber-700 bg-amber-50">
                Hiển thị 50 dòng đầu (Tệp có {previewData.summary.total} dòng)
              </Badge>
            )}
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
                  {filteredRows.map((row) => {
                    const hasError = row.diagnostics.some(
                      (d) => d.severity === 'ERROR',
                    );
                    const decision = rowDecisions[row.rowNumber]?.action ?? 'CREATE';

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
                          <Badge variant="outline" className="font-mono text-[11px]">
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
                                  <XCircle className="size-3 shrink-0 mt-0.5" />
                                ) : (
                                  <AlertTriangle className="size-3 shrink-0 mt-0.5" />
                                )}
                                <span>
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
                                  | 'CREATE'
                                  | 'REUSE'
                                  | 'SKIP';
                                setRowDecisions((prev) => ({
                                  ...prev,
                                  [row.rowNumber]: { action: newAction },
                                }));
                              }}
                            >
                              <option value="CREATE">Tạo mới (CREATE)</option>
                              {row.existing &&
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
              <span>Tiến hành xác nhận nạp ({decisionStats.create + decisionStats.reuse} dòng)</span>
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
                      : draftTopics.find((t) => t.id === selectedTopicId)?.cefrLevel}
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

            {/* Counts breakdown */}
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

          <div className="flex items-center justify-end gap-2.5 border-t border-border/60 pt-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isCommitting}
              onClick={() => setIsCommitModalOpen(false)}
            >
              Hủy
            </Button>

            <Button
              type="button"
              className={`${primaryButton} h-9 px-4 text-xs font-semibold`}
              disabled={
                isCommitting || !confirmSourceRights || !confirmCefr
              }
              onClick={handleExecuteCommit}
            >
              {isCommitting ? (
                <>
                  <RefreshCw className="size-3.5 mr-1.5 animate-spin" />
                  <span>Đang thực thi giao dịch...</span>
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
          {actionResult && actionResult.rows && actionResult.rows.length > 0 && (
            <Card className="overflow-hidden rounded-2xl border-border/80 bg-surface shadow-xs">
              <div className="border-b border-border/60 bg-muted/30 p-4 flex items-center justify-between">
                <h3 className="text-sm font-bold text-foreground">
                  Bảng kết quả từng dòng
                </h3>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs font-medium gap-1.5"
                  onClick={handleRefreshBatch}
                >
                  <RefreshCw className="size-3.5" />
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
                            <Badge variant="secondary" className="text-[10px]">
                              SKIPPED
                            </Badge>
                          ) : (
                            <Badge variant="destructive" className="text-[10px]">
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
                                  className="text-[11px] text-destructive flex items-center gap-1 font-medium"
                                >
                                  <XCircle className="size-3 shrink-0" />
                                  <span>
                                    <code className="font-mono">[{diag.code}]</code>{' '}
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
