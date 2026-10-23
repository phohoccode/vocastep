'use client';

import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Filter,
  FolderPlus,
  ImagePlay,
  Pencil,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CircleAlert,
  UploadCloud,
  Sparkles,
  BookOpen,
  X,
  Info,
  ImageIcon,
  ImageOff,
  Volume2,
  VolumeX,
  Layers,
  AlertTriangle,
  Search,
  Copy,
  Check,
  FilePlus2,
  RotateCcw,
  Save,
  TableProperties,
  LayoutGrid,
  MoreHorizontal,
  Link2Off,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { BulkImportStudio } from './bulk-import/bulk-import-studio';
import { EnrichmentModal } from './enrichment/enrichment-modal';
import { TopicCoverManager } from './topic-cover-manager';
import { TopicSensePickerModal } from './topic-sense-picker-modal';
import { TopicCreateModal } from './topic-create-modal';
import { MediaCreateModal } from './media-create-modal';
import { MediaCleanupModal } from './media-cleanup-modal';
import { BatchDashboard } from './batches/batch-dashboard';
import { BatchDetail } from './batches/batch-detail';
import { ReviewQueue } from './review-queue/review-queue';
import { TopicAutoMediaModal } from './topic-auto-media/topic-auto-media-modal';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/components/auth-provider';
import {
  EmptyState,
  inputClass,
  Loading,
  Pagination,
  PageHeading,
  primaryButton,
  secondaryButton,
} from '@/components/ui';
import { adminApi, type AdminInput } from '@/lib/admin-api';
import { ApiClientError } from '@/lib/api-client';
import { CEFR_CODES } from '@/lib/types';
import { useResource } from '@/lib/use-resource';
import type {
  AdminEntry,
  AdminMedia,
  AdminSense,
  AdminTopic,
} from '@/lib/admin-types';
import {
  AdminError,
  ConfirmAction,
  EditorForm,
  StatusBadge,
  entryFields,
  mediaFields,
  safeMediaUrl,
  senseFields,
  topicFields,
} from './admin-controls';
import { MediaUpload } from './media-upload';
import { uploadApi } from '@/lib/media-upload';
import { evaluatePublicationReadiness } from './admin-errors';

function useAdmin() {
  const { session } = useAuth();
  return useCallback(
    <T,>(operation: (token: string) => Promise<T>) =>
      session.authenticated(operation),
    [session],
  );
}

function ResourceState({
  loading,
  error,
  retry,
}: {
  loading: boolean;
  error: unknown;
  retry: () => void;
}) {
  return loading ? (
    <Loading />
  ) : error ? (
    <div className="space-y-4">
      <AdminError error={error} />
      <Button className={secondaryButton} onClick={retry}>
        Tải lại
      </Button>
    </div>
  ) : null;
}

export function AdminStudio({ path }: { path: string[] }) {
  if (path.length === 0 || (path.length === 1 && path[0] === 'topics'))
    return <Topics />;
  if (path.length === 2 && path[0] === 'topics')
    return <TopicEditor id={path[1]} />;
  if (path.length === 1 && path[0] === 'entries') return <Entries />;
  if (path.length === 2 && path[0] === 'entries')
    return <EntryEditor id={path[1]} />;
  if (path.length === 1 && path[0] === 'media') return <MediaStudio />;
  if (path.length === 1 && path[0] === 'bulk-import')
    return <BulkImportStudio />;
  if (path.length === 1 && path[0] === 'batches') return <BatchDashboard />;
  if (path.length === 2 && path[0] === 'batches')
    return <BatchDetail batchId={path[1]} />;
  if (path.length === 1 && (path[0] === 'review' || path[0] === 'review-queue'))
    return <ReviewQueue />;
  return (
    <div className="space-y-5 py-8 text-center">
      <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
        404 — Không tìm thấy trang
      </h1>
      <p className="text-sm text-text-muted">
        Đường dẫn không tồn tại trong Content Studio.
      </p>
      <Link className={secondaryButton} href="/admin/content">
        Trở về Content Studio
      </Link>
    </div>
  );
}

function Topics() {
  const call = useAdmin();
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [feedback, setFeedback] = useState<{
    id: string;
    title: string;
  } | null>(null);
  const [query, setQuery] = useState({
    search: '',
    level: '',
    status: '',
    page: 1,
  });
  const load = useCallback(
    () => call((token) => adminApi.topics(token, { ...query, limit: 20 })),
    [call, query],
  );
  const result = useResource(load, 'admin-topics');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border/50 pb-5">
        <PageHeading step="Content Studio" title="Chủ đề từ vựng">
          <p>
            Biên tập nội dung thật; duyệt media và xuất bản là các thao tác
            riêng biệt.
          </p>
        </PageHeading>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            className={`${secondaryButton} gap-2 shadow-xs`}
            href="/admin/content/bulk-import"
          >
            <UploadCloud aria-hidden className="size-4 text-primary" />
            <span>Nhập hàng loạt</span>
          </Link>
          <Button
            type="button"
            className={`${primaryButton} gap-2 shadow-xs cursor-pointer`}
            onClick={() => setCreateOpen(true)}
          >
            <FolderPlus aria-hidden className="size-4" />
            <span>Tạo chủ đề</span>
          </Button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-success/30 bg-success/10 p-4 text-sm font-semibold text-success shadow-2xs"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2
              aria-hidden
              className="size-5 shrink-0 text-success"
            />
            <span>
              Đã tạo chủ đề <strong>{feedback.title}</strong> thành công!
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={`/admin/content/topics/${encodeURIComponent(feedback.id)}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-success/20 px-3.5 py-1.5 text-xs font-bold text-success hover:bg-success/30 transition-colors"
            >
              <span>Biên tập chủ đề</span>
              <ArrowRight aria-hidden className="size-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-success/70 hover:text-success p-1 rounded-md cursor-pointer"
              aria-label="Đóng thông báo"
            >
              <X aria-hidden className="size-4" />
            </button>
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <Card asChild>
        <form
          className="grid gap-4 rounded-2xl border border-border/70 bg-surface/90 p-5 shadow-xs sm:grid-cols-2 lg:grid-cols-4"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            setQuery({
              search: String(data.get('search') ?? '').trim(),
              level: String(data.get('level') ?? ''),
              status: String(data.get('status') ?? ''),
              page: 1,
            });
          }}
        >
          <Label className="space-y-1.5 text-xs font-bold uppercase tracking-wider text-text-muted">
            Tìm tên / mô tả
            <Input name="search" maxLength={100} className={inputClass} />
          </Label>
          <Label className="space-y-1.5 text-xs font-bold uppercase tracking-wider text-text-muted">
            CEFR
            <NativeSelect name="level" className={inputClass}>
              <option value="">Tất cả</option>
              {CEFR_CODES.map((level) => (
                <option key={level}>{level}</option>
              ))}
            </NativeSelect>
          </Label>
          <Label className="space-y-1.5 text-xs font-bold uppercase tracking-wider text-text-muted">
            Trạng thái
            <NativeSelect name="status" className={inputClass}>
              <option value="">Tất cả</option>
              {['DRAFT', 'PUBLISHED', 'ARCHIVED'].map((status) => (
                <option key={status}>{status}</option>
              ))}
            </NativeSelect>
          </Label>
          <Button className={`${secondaryButton} self-end gap-2`}>
            <Filter aria-hidden className="size-4" />
            <span>Lọc chủ đề</span>
          </Button>
        </form>
      </Card>

      <ResourceState {...result} retry={result.retry} />

      {result.data && (
        <>
          <div className="grid gap-5 md:grid-cols-2">
            {result.data.data.length === 0 ? (
              <div className="col-span-full">
                <EmptyState>Chưa có chủ đề phù hợp.</EmptyState>
              </div>
            ) : (
              result.data.data.map((topic) => (
                <Card asChild key={topic.id}>
                  <article className="flex flex-col justify-between space-y-4 rounded-2xl border border-border/80 bg-surface p-6 shadow-xs transition-all hover:border-primary/40 hover:shadow-card">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h2 className="break-words text-xl font-bold tracking-tight text-foreground">
                          {topic.title}
                        </h2>
                        <StatusBadge status={topic.status} />
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
                        <span className="rounded-md bg-primary/10 px-2 py-0.5 font-bold text-primary">
                          {topic.cefrLevel}
                        </span>
                        <span>·</span>
                        <span>
                          {topic.vocabularyCount ?? '—'} nghĩa được liên kết
                        </span>
                      </div>

                      <p className="break-all font-mono text-xs text-text-muted">
                        Slug: {topic.slug}
                      </p>
                    </div>

                    <div className="border-t border-border/40 pt-3">
                      <Link
                        className={`${secondaryButton} w-full justify-between text-sm font-semibold`}
                        href={`/admin/content/topics/${encodeURIComponent(topic.id)}`}
                      >
                        <span className="flex items-center gap-2">
                          <Pencil aria-hidden className="size-4 text-primary" />
                          Biên tập chủ đề
                        </span>
                      </Link>
                    </div>
                  </article>
                </Card>
              ))
            )}
          </div>
          <Pagination
            {...result.data.meta}
            onPage={(page) => setQuery({ ...query, page })}
          />
        </>
      )}

      <p className="text-xs text-text-muted leading-relaxed">
        API lưu audit cho các thao tác, nhưng chưa có endpoint đọc lịch sử
        audit. Danh sách không cung cấp chỉ số sẵn sàng media.
      </p>

      <TopicCreateModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        onSuccess={(createdTopic, mode) => {
          if (mode === 'edit') {
            router.push(
              `/admin/content/topics/${encodeURIComponent(createdTopic.id)}`,
            );
          } else {
            result.retry();
            setFeedback({ id: createdTopic.id, title: createdTopic.title });
          }
        }}
      />
    </div>
  );
}

function TopicPublicationChecklist({ topic }: { topic: AdminTopic }) {
  const readiness = evaluatePublicationReadiness(topic);

  return (
    <Card className="space-y-4 rounded-2xl border border-border/80 bg-surface/95 p-6 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/40 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <CheckCircle2 className="size-4" aria-hidden />
          </span>
          <div>
            <h3 className="text-base font-bold text-foreground">
              Điều kiện xuất bản chủ đề
            </h3>
            <p className="text-xs text-text-muted">
              Kiểm tra trước chất lượng nội dung và media để sẵn sàng xuất bản
            </p>
          </div>
        </div>
        <Badge
          variant={readiness.isReady ? 'default' : 'secondary'}
          className={
            readiness.isReady
              ? 'bg-emerald-500/15 text-emerald-700 border-emerald-300 font-semibold text-xs'
              : 'bg-amber-500/15 text-amber-800 border-amber-300 font-semibold text-xs'
          }
        >
          {readiness.isReady
            ? 'Đủ điều kiện xuất bản'
            : `Chưa đủ điều kiện (${readiness.passedCount}/${readiness.totalCount} mục đạt)`}
        </Badge>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        {readiness.items.map((item) => (
          <div
            key={item.id}
            className={`flex items-start gap-3 rounded-xl border p-3 text-xs leading-relaxed transition-colors ${
              item.passed
                ? 'border-emerald-200/80 bg-emerald-50/40'
                : 'border-amber-200/80 bg-amber-50/40'
            }`}
          >
            {item.passed ? (
              <CheckCircle2
                aria-hidden
                className="mt-0.5 size-4 shrink-0 text-emerald-600"
              />
            ) : (
              <CircleAlert
                aria-hidden
                className="mt-0.5 size-4 shrink-0 text-amber-700"
              />
            )}
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex flex-wrap items-baseline justify-between gap-1.5">
                <span className="font-semibold text-foreground">
                  {item.label}
                </span>
                <span
                  className={`font-mono text-[11px] font-bold ${
                    item.passed ? 'text-emerald-700' : 'text-amber-800'
                  }`}
                >
                  {item.currentValue}
                </span>
              </div>
              <p className="text-text-muted">{item.hint}</p>
            </div>
          </div>
        ))}
      </div>

      <p className="text-[11px] text-text-muted">
        Lưu ý: Bảng kiểm tra trên giúp phát hiện sớm các thiếu sót. Khi nhấn
        &quot;Xuất bản chủ đề&quot;, máy chủ sẽ thực hiện kiểm tra giao dịch độc
        lập.
      </p>
    </Card>
  );
}

function TopicEditor({ id }: { id: string }) {
  const call = useAdmin();
  const router = useRouter();
  const load = useCallback(async () => {
    if (id === 'new') return null;
    const { data } = await call((token) => adminApi.topic(token, id));
    if (!data.vocabulary)
      throw new ApiClientError(
        200,
        'INVALID_RESPONSE',
        'Thiếu liên kết nghĩa.',
      );
    return data;
  }, [call, id]);
  const result = useResource(load, `admin-topic-${id}`);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  async function action(operation: () => Promise<unknown>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    setFeedback('');
    try {
      await operation();
      const fresh = await load();
      if (!fresh) throw new Error();
      result.retry();
      setFeedback('Máy chủ đã xác nhận. Đang tải trạng thái mới.');
    } catch (e) {
      setError(e);
      throw e;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const topic = result.data;

  return (
    <div className="space-y-6">
      <Link className={`${secondaryButton} gap-1.5`} href="/admin/content">
        <ArrowLeft aria-hidden className="size-4" />
        <span>Về danh sách chủ đề</span>
      </Link>

      <PageHeading
        step="Content Studio / Chủ đề"
        title={id === 'new' ? 'Tạo chủ đề' : 'Biên tập chủ đề'}
      />

      {id !== 'new' && <ResourceState {...result} retry={result.retry} />}
      {feedback && (
        <p
          role="status"
          className="rounded-xl border border-success/30 bg-success/10 p-4 text-sm font-semibold text-success"
        >
          {feedback}
        </p>
      )}
      <AdminError error={error} context={{ topic }} />

      {(id === 'new' || topic) && (
        <>
          {topic && (
            <>
              <TopicPublicationChecklist topic={topic} />

              <Card className="space-y-4 rounded-2xl border border-border/80 bg-surface/90 p-6 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/40 pb-3">
                  <div className="flex items-center gap-3">
                    <StatusBadge status={topic.status} />
                    <span className="font-mono text-xs text-text-muted">
                      ID: {topic.id}
                    </span>
                  </div>
                </div>

                <p className="text-xs text-text-muted leading-relaxed">
                  Gỡ xuất bản trước khi sửa chủ đề, liên kết hoặc thứ tự. Nội
                  dung đã lưu trữ không thể sửa qua API hiện tại.
                </p>

                <div className="flex flex-wrap gap-2.5 pt-1">
                  <ConfirmAction
                    label="Xuất bản chủ đề"
                    disabled={busy || topic.status !== 'DRAFT'}
                    context={{ topic }}
                    description="Chủ đề sẽ hiển thị cho học viên. Máy chủ sẽ kiểm tra ít nhất 5 nghĩa đúng CEFR, ảnh/audio đã duyệt và metadata đầy đủ. Đây không phải kiểm tra độ phù hợp cho mọi hoạt động Learning."
                    onConfirm={() =>
                      action(() =>
                        call((token) =>
                          adminApi.topicAction(token, id, 'publish'),
                        ),
                      )
                    }
                  />
                  <ConfirmAction
                    label="Gỡ xuất bản"
                    disabled={busy || topic.status !== 'PUBLISHED'}
                    context={{ topic }}
                    description="Chuyển chủ đề về DRAFT, ẩn khỏi danh mục học viên và cho phép biên tập. Lịch sử được giữ lại."
                    onConfirm={() =>
                      action(() =>
                        call((token) =>
                          adminApi.topicAction(token, id, 'unpublish'),
                        ),
                      )
                    }
                  />
                  <ConfirmAction
                    label="Lưu trữ chủ đề"
                    disabled={busy || topic.status !== 'DRAFT'}
                    context={{ topic }}
                    description="Lưu trữ chủ đề bản nháp. Không xóa nghĩa hoặc lịch sử; API không có thao tác khôi phục chủ đề lưu trữ."
                    onConfirm={() =>
                      action(() =>
                        call((token) =>
                          adminApi.topicAction(token, id, 'archive'),
                        ),
                      )
                    }
                  />
                </div>
              </Card>
            </>
          )}

          <EditorForm
            key={topic ? `${id}-${topic.updatedAt}` : 'new'}
            title="Thông tin chủ đề"
            context={{ topic }}
            fields={topicFields}
            initial={topic ? { ...topic } : {}}
            disabled={busy || (!!topic && topic.status !== 'DRAFT')}
            onSave={async (input) => {
              if (id === 'new') {
                const { data } = await call((token) =>
                  adminApi.createTopic(token, input),
                );
                router.push(
                  `/admin/content/topics/${encodeURIComponent(data.id)}`,
                );
              } else
                await action(() =>
                  call((token) => adminApi.patchTopic(token, id, input)),
                );
            }}
          />

          {topic && (
            <TopicCoverManager
              key={`cover-${topic.id}-${topic.updatedAt}-${topic.coverMediaId}`}
              topic={topic}
              disabled={busy || topic.status !== 'DRAFT'}
              busy={busy}
              onCoverChange={async (coverMediaId) => {
                await action(() =>
                  call((token) =>
                    adminApi.patchTopic(token, topic.id, { coverMediaId }),
                  ),
                );
              }}
            />
          )}

          {topic && (
            <TopicVocabulary
              key={`${topic.id}-${topic.updatedAt}-${topic.vocabulary?.map((item) => `${item.vocabularySenseId}:${item.displayOrder}:${item.note}`).join(',')}`}
              topic={topic}
              busy={busy}
              action={action}
            />
          )}
        </>
      )}
    </div>
  );
}

function TopicSenseRow({
  link,
  topic,
  disabled,
  action,
  call,
}: {
  link: NonNullable<AdminTopic['vocabulary']>[number];
  topic: AdminTopic;
  disabled: boolean;
  action: (operation: () => Promise<unknown>) => Promise<void>;
  call: ReturnType<typeof useAdmin>;
}) {
  const [order, setOrder] = useState<string>(() =>
    String(link.displayOrder ?? 0),
  );
  const [note, setNote] = useState<string>(() => link.note ?? '');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const [actionOpen, setActionOpen] = useState(false);

  useEffect(() => {
    setOrder(String(link.displayOrder ?? 0));
    setNote(link.note ?? '');
    setDirty(false);
  }, [link.displayOrder, link.note]);

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (disabled || saving) return;
    setSaving(true);
    setError(null);
    try {
      const orderNum = Number(order);
      const safeOrder =
        isNaN(orderNum) || orderNum < 0 ? 0 : Math.min(orderNum, 100000);
      const trimmedNote = note.trim();
      const input: AdminInput = {
        displayOrder: safeOrder,
      };
      if (trimmedNote) {
        input.note = trimmedNote;
      } else if (link.note) {
        input.note = '';
      }

      await action(() =>
        call((token) =>
          adminApi.association(token, topic.id, link.vocabularySenseId, input),
        ),
      );
      setDirty(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  const meaningVi = link.vocabularySense?.meaningVi ?? link.vocabularySenseId;
  const isCefrMismatch =
    !!link.vocabularySense?.cefrLevel &&
    link.vocabularySense.cefrLevel !== topic.cefrLevel;
  const imageStatus = link.vocabularySense?.imageMedia?.status;
  const audioStatus = link.vocabularySense?.entry?.pronunciationAudio?.status;

  return (
    <form
      role="form"
      aria-label={`Thứ tự / ghi chú ${meaningVi}`}
      onSubmit={handleSubmit}
      className={`grid grid-cols-[64px_minmax(200px,2fr)_130px_minmax(160px,1.5fr)_64px] gap-3 items-center px-4 py-3 transition-colors ${
        dirty
          ? 'bg-primary/5 dark:bg-primary/10'
          : 'hover:bg-muted/30 dark:hover:bg-muted/10'
      }`}
    >
      {/* 1. Display Order (#) */}
      <div className="flex items-center justify-center">
        <Label htmlFor={`order-${link.vocabularySenseId}`} className="sr-only">
          Thứ tự *
        </Label>
        <Input
          id={`order-${link.vocabularySenseId}`}
          aria-label="Thứ tự *"
          type="number"
          min={0}
          max={100000}
          value={order}
          onChange={(e) => {
            setOrder(e.target.value);
            setDirty(true);
            setSaved(false);
          }}
          disabled={disabled || saving}
          className="h-8.5 w-16 text-center text-xs font-mono font-medium px-1 bg-surface"
        />
      </div>

      {/* 2. Word & Meaning */}
      <div className="min-w-0 pr-2">
        <div className="flex items-baseline gap-1.5 flex-wrap">
          <p className="break-words text-sm font-bold text-foreground">
            {link.vocabularySense?.entry?.headword ?? 'Nghĩa'} —{' '}
            <span className="text-primary font-semibold">
              {link.vocabularySense?.meaningVi}
            </span>{' '}
            ·{' '}
            <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-semibold text-text-muted">
              {link.vocabularySense?.cefrLevel}
            </span>
          </p>
          {isCefrMismatch && (
            <span
              title={`CEFR ${link.vocabularySense?.cefrLevel} khác cấp độ chủ đề (${topic.cefrLevel})`}
              className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 bg-amber-500/15 text-amber-700 dark:text-amber-400 text-[10px] font-medium"
            >
              <AlertTriangle className="size-3" aria-hidden />
              Khác CEFR
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 mt-0.5 text-[11px] text-text-muted font-mono truncate">
          <span>ID nghĩa: {link.vocabularySenseId}</span>
          {link.vocabularySense?.partOfSpeech && (
            <span className="font-sans italic text-text-muted/70">
              ({link.vocabularySense.partOfSpeech})
            </span>
          )}
        </div>
      </div>

      {/* 3. Media Status */}
      <div className="min-w-0 text-xs">
        <div className="sr-only">
          Ảnh: {imageStatus ?? 'chưa có'} · Audio: {audioStatus ?? 'chưa có'}
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-1.5 text-[11px]">
            <span className="text-text-muted text-[10px] w-8 shrink-0">
              Ảnh:
            </span>
            {imageStatus === 'APPROVED' ? (
              <span className="inline-flex items-center gap-1 rounded bg-success/15 text-success px-1.5 py-0.5 font-medium text-[11px]">
                <ImageIcon className="size-3" aria-hidden />
                Đã duyệt
              </span>
            ) : imageStatus === 'DRAFT' ? (
              <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 text-amber-700 dark:text-amber-400 px-1.5 py-0.5 font-medium text-[11px]">
                <ImageIcon className="size-3" aria-hidden />
                Chờ duyệt
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded bg-muted text-text-muted px-1.5 py-0.5 text-[11px]">
                <ImageOff className="size-3" aria-hidden />
                chưa có
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 text-[11px]">
            <span className="text-text-muted text-[10px] w-8 shrink-0">
              Audio:
            </span>
            {audioStatus === 'APPROVED' ? (
              <span className="inline-flex items-center gap-1 rounded bg-success/15 text-success px-1.5 py-0.5 font-medium text-[11px]">
                <Volume2 className="size-3" aria-hidden />
                Đã duyệt
              </span>
            ) : audioStatus === 'DRAFT' ? (
              <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 text-amber-700 dark:text-amber-400 px-1.5 py-0.5 font-medium text-[11px]">
                <Volume2 className="size-3" aria-hidden />
                Chờ duyệt
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded bg-muted text-text-muted px-1.5 py-0.5 text-[11px]">
                <VolumeX className="size-3" aria-hidden />
                chưa có
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 4. Editorial Note */}
      <div className="min-w-0">
        <Label htmlFor={`note-${link.vocabularySenseId}`} className="sr-only">
          Ghi chú
        </Label>
        <Input
          id={`note-${link.vocabularySenseId}`}
          aria-label="Ghi chú"
          type="text"
          maxLength={255}
          placeholder="Ghi chú thêm..."
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            setDirty(true);
            setSaved(false);
          }}
          disabled={disabled || saving}
          className="h-8.5 text-xs px-3 bg-surface w-full"
        />
      </div>

      {/* 5. Actions (3-dots open action dialog) */}
      <div className="flex items-center justify-center">
        <Dialog open={actionOpen} onOpenChange={setActionOpen}>
          <DialogTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={`Thao tác ${meaningVi}`}
              title={`Thao tác cho nghĩa "${meaningVi}"`}
              className={`h-8.5 w-8.5 p-0 rounded-lg relative transition-all ${
                dirty
                  ? 'border-primary/50 text-primary bg-primary/5 hover:bg-primary/10 ring-1 ring-primary/20'
                  : 'hover:bg-muted text-text-muted hover:text-foreground'
              }`}
            >
              <MoreHorizontal className="size-4" aria-hidden />
              {dirty && (
                <span
                  className="absolute -top-1 -right-1 size-2.5 rounded-full bg-primary ring-2 ring-surface animate-pulse"
                  title="Có thay đổi chưa lưu"
                />
              )}
            </Button>
          </DialogTrigger>

          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base font-bold">
                <Sparkles className="size-4 text-primary" aria-hidden />
                <span>Thao tác nghĩa từ vựng</span>
              </DialogTitle>
              <DialogDescription className="text-xs text-text-muted">
                {link.vocabularySense?.entry?.headword ?? 'Nghĩa'} —{' '}
                <span className="font-semibold text-foreground">
                  {link.vocabularySense?.meaningVi}
                </span>{' '}
                · Cấp độ{' '}
                <span className="font-semibold text-primary">
                  {link.vocabularySense?.cefrLevel}
                </span>
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 py-1">
              {/* Summary info */}
              <div className="rounded-xl border border-border/70 bg-muted/30 p-3 text-xs space-y-1.5">
                <div className="flex items-center justify-between text-text-muted">
                  <span>ID nghĩa từ vựng:</span>
                  <span className="font-mono text-[11px] text-foreground font-semibold">
                    {link.vocabularySenseId}
                  </span>
                </div>
                <div className="flex items-center justify-between text-text-muted">
                  <span>Thứ tự hiển thị:</span>
                  <span className="font-mono font-bold text-foreground">
                    #{order}
                  </span>
                </div>
                <div className="flex items-center justify-between text-text-muted">
                  <span>Ghi chú nội bộ:</span>
                  <span className="italic text-foreground truncate max-w-[200px]">
                    {note || '(Chưa có ghi chú)'}
                  </span>
                </div>
                {dirty && (
                  <div className="pt-1 text-primary font-medium flex items-center gap-1.5 text-xs">
                    <span className="size-2 rounded-full bg-primary animate-pulse" />
                    Có thay đổi thứ tự / ghi chú chưa lưu
                  </div>
                )}
              </div>

              {/* Action 1: Lưu bản nháp */}
              <div className="rounded-xl border border-border/80 bg-surface p-3.5 flex items-center justify-between gap-3 shadow-2xs">
                <div className="space-y-0.5">
                  <div className="font-semibold text-xs text-foreground flex items-center gap-1.5">
                    <Save className="size-3.5 text-primary" aria-hidden />
                    <span>Lưu bản nháp</span>
                  </div>
                  <p className="text-[11px] text-text-muted">
                    Lưu các thay đổi thứ tự và ghi chú cho nghĩa này.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={dirty ? 'default' : 'outline'}
                  disabled={disabled || saving}
                  onClick={async () => {
                    await handleSubmit();
                  }}
                  className={`h-8.5 px-3 text-xs font-semibold gap-1.5 shrink-0 ${
                    dirty ? `${primaryButton} shadow-xs` : 'hover:bg-muted'
                  }`}
                >
                  {saving ? (
                    <RotateCcw className="size-3.5 animate-spin" aria-hidden />
                  ) : saved ? (
                    <Check className="size-3.5 text-success" aria-hidden />
                  ) : (
                    <Save className="size-3.5" aria-hidden />
                  )}
                  <span>
                    {saving ? 'Đang lưu…' : saved ? 'Đã lưu' : 'Lưu bản nháp'}
                  </span>
                </Button>
              </div>

              {/* Action 2: Biên tập & Tra cứu */}
              {link.vocabularySense?.entryId && (
                <div className="rounded-xl border border-border/80 bg-surface p-3.5 flex items-center justify-between gap-3 shadow-2xs">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-xs text-foreground flex items-center gap-1.5">
                      <Pencil className="size-3.5 text-primary" aria-hidden />
                      <span>Biên tập & Tra cứu</span>
                    </div>
                    <p className="text-[11px] text-text-muted">
                      Mở trang chi tiết từ vựng để tra cứu nghĩa khác, sửa IPA,
                      audio/ảnh.
                    </p>
                  </div>
                  <Link
                    href={`/admin/content/entries/${encodeURIComponent(link.vocabularySense.entryId)}?topicId=${encodeURIComponent(topic.id)}`}
                    className={`${secondaryButton} h-8.5 px-3 text-xs gap-1.5 shrink-0`}
                    title="Biên tập từ vựng & tra cứu nghĩa"
                  >
                    <Pencil aria-hidden className="size-3.5 text-primary" />
                    <span>Biên tập</span>
                  </Link>
                </div>
              )}

              {/* Action 3: Bỏ liên kết */}
              <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-3.5 flex items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="font-semibold text-xs text-destructive flex items-center gap-1.5">
                    <Link2Off className="size-3.5" aria-hidden />
                    <span>Bỏ liên kết khỏi chủ đề</span>
                  </div>
                  <p className="text-[11px] text-text-muted">
                    Chỉ gỡ khỏi chủ đề này; không xóa dữ liệu gốc của từ vựng.
                  </p>
                </div>
                <ConfirmAction
                  label={`Bỏ liên kết ${meaningVi}`}
                  description="Chỉ bỏ liên kết khỏi chủ đề; không xóa từ hoặc nghĩa."
                  disabled={disabled}
                  size="sm"
                  className="h-8.5 px-3 text-xs text-destructive hover:text-destructive hover:bg-destructive/10 gap-1.5 border-destructive/30 hover:border-destructive/60 bg-surface shrink-0"
                  onConfirm={async () => {
                    await action(() =>
                      call((token) =>
                        adminApi.detach(
                          token,
                          topic.id,
                          link.vocabularySenseId,
                        ),
                      ),
                    );
                    setActionOpen(false);
                  }}
                />
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {error ? (
        <div className="col-span-12 pt-1">
          <AdminError error={error} />
        </div>
      ) : null}
    </form>
  );
}

function TopicSenseCard({
  link,
  topic,
  disabled,
  action,
  call,
}: {
  link: NonNullable<AdminTopic['vocabulary']>[number];
  topic: AdminTopic;
  disabled: boolean;
  action: (operation: () => Promise<unknown>) => Promise<void>;
  call: ReturnType<typeof useAdmin>;
}) {
  const meaningVi = link.vocabularySense?.meaningVi ?? link.vocabularySenseId;
  return (
    <Card asChild key={link.vocabularySenseId}>
      <article className="space-y-4 rounded-2xl border border-border/80 bg-surface p-6 shadow-xs">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border/40 pb-3">
          <p className="break-words text-lg font-bold text-foreground">
            {link.vocabularySense?.entry?.headword ?? 'Nghĩa'} —{' '}
            <span className="text-primary font-semibold">
              {link.vocabularySense?.meaningVi}
            </span>{' '}
            ·{' '}
            <span className="rounded bg-muted px-2 py-0.5 text-xs font-semibold text-text-muted">
              {link.vocabularySense?.cefrLevel}
            </span>
          </p>

          {link.vocabularySense?.entryId && (
            <Link
              href={`/admin/content/entries/${encodeURIComponent(link.vocabularySense.entryId)}?topicId=${encodeURIComponent(topic.id)}`}
              className={`${secondaryButton} text-xs gap-1.5`}
            >
              <Pencil aria-hidden className="size-3.5 text-primary" />
              <span>Biên tập & Tra cứu</span>
            </Link>
          )}
        </div>

        <p className="break-all font-mono text-xs text-text-muted">
          ID nghĩa: {link.vocabularySenseId} · Ảnh:{' '}
          {link.vocabularySense?.imageMedia?.status ?? 'chưa có'} · Audio:{' '}
          {link.vocabularySense?.entry?.pronunciationAudio?.status ?? 'chưa có'}
        </p>

        <EditorForm
          title={`Thứ tự / ghi chú ${meaningVi}`}
          fields={[
            {
              name: 'displayOrder',
              label: 'Thứ tự',
              kind: 'order',
              required: true,
              colSpan: 'half',
            },
            { name: 'note', label: 'Ghi chú', max: 255, colSpan: 'half' },
          ]}
          initial={{ ...link }}
          disabled={disabled}
          onSave={(input) =>
            action(() =>
              call((token) =>
                adminApi.association(
                  token,
                  topic.id,
                  link.vocabularySenseId,
                  input,
                ),
              ),
            )
          }
        />

        <div className="pt-1">
          <ConfirmAction
            label={`Bỏ liên kết ${meaningVi}`}
            description="Chỉ bỏ liên kết khỏi chủ đề; không xóa từ hoặc nghĩa."
            disabled={disabled}
            onConfirm={() =>
              action(() =>
                call((token) =>
                  adminApi.detach(token, topic.id, link.vocabularySenseId),
                ),
              )
            }
          />
        </div>
      </article>
    </Card>
  );
}

function TopicVocabulary({
  topic,
  busy,
  action,
}: {
  topic: AdminTopic;
  busy: boolean;
  action: (operation: () => Promise<unknown>) => Promise<void>;
}) {
  const call = useAdmin();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [autoMediaOpen, setAutoMediaOpen] = useState(false);
  const hasAttachedMedia = useRef(false);
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<
    'all' | 'missing_media' | 'mismatch_cefr'
  >('all');
  const [sortBy, setSortBy] = useState<
    'order_asc' | 'order_desc' | 'alphabetical'
  >('order_asc');

  const disabled = busy || topic.status !== 'DRAFT';
  const vocabulary = useMemo(() => topic.vocabulary ?? [], [topic.vocabulary]);

  const withApprovedImage = vocabulary.filter(
    (l) => l.vocabularySense?.imageMedia?.status === 'APPROVED',
  ).length;
  const withApprovedAudio = vocabulary.filter(
    (l) => l.vocabularySense?.entry?.pronunciationAudio?.status === 'APPROVED',
  ).length;
  const cefrMismatchCount = vocabulary.filter(
    (l) => l.vocabularySense && l.vocabularySense.cefrLevel !== topic.cefrLevel,
  ).length;
  const missingMediaCount = vocabulary.filter(
    (l) =>
      l.vocabularySense?.imageMedia?.status !== 'APPROVED' ||
      l.vocabularySense?.entry?.pronunciationAudio?.status !== 'APPROVED',
  ).length;

  const filteredLinks = useMemo(() => {
    return vocabulary
      .filter((link) => {
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const headword =
            link.vocabularySense?.entry?.headword?.toLowerCase() ?? '';
          const meaningVi =
            link.vocabularySense?.meaningVi?.toLowerCase() ?? '';
          const id = link.vocabularySenseId.toLowerCase();
          const note = link.note?.toLowerCase() ?? '';
          if (
            !headword.includes(q) &&
            !meaningVi.includes(q) &&
            !id.includes(q) &&
            !note.includes(q)
          ) {
            return false;
          }
        }

        if (filter === 'missing_media') {
          const hasImage =
            link.vocabularySense?.imageMedia?.status === 'APPROVED';
          const hasAudio =
            link.vocabularySense?.entry?.pronunciationAudio?.status ===
            'APPROVED';
          if (hasImage && hasAudio) return false;
        }

        if (filter === 'mismatch_cefr') {
          if (link.vocabularySense?.cefrLevel === topic.cefrLevel) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'order_desc') {
          return (b.displayOrder ?? 0) - (a.displayOrder ?? 0);
        }
        if (sortBy === 'alphabetical') {
          const wordA = a.vocabularySense?.entry?.headword ?? '';
          const wordB = b.vocabularySense?.entry?.headword ?? '';
          return wordA.localeCompare(wordB);
        }
        return (a.displayOrder ?? 0) - (b.displayOrder ?? 0);
      });
  }, [vocabulary, searchQuery, filter, sortBy, topic.cefrLevel]);

  return (
    <section className="space-y-4 border-t border-border/60 pt-6">
      {/* Header section with counts and action button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
            <span>Nghĩa trong chủ đề</span>
            <Badge variant="outline" className="text-xs font-semibold">
              {vocabulary.length} nghĩa
            </Badge>
          </h2>
          <p className="text-xs text-text-muted mt-1 leading-relaxed max-w-xl">
            Mỗi liên kết trỏ tới một nghĩa cụ thể. Chọn trực tiếp từ vựng có sẵn
            bằng bộ tìm kiếm tích hợp, không cần sao chép ID.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            disabled={disabled}
            onClick={() => setAutoMediaOpen(true)}
            variant="outline"
            className="gap-2 text-xs font-semibold shadow-xs border-primary/40 text-primary hover:bg-primary/5 cursor-pointer"
          >
            <Sparkles className="size-4 text-primary" aria-hidden />
            <span>Tự động bổ sung Media</span>
          </Button>

          <Button
            type="button"
            disabled={disabled}
            onClick={() => setPickerOpen(true)}
            className={`${primaryButton} gap-2 text-xs font-semibold shadow-xs`}
          >
            <FolderPlus className="size-4" aria-hidden />
            <span>Thêm từ / nghĩa vào chủ đề</span>
          </Button>
        </div>
      </div>

      <TopicSensePickerModal
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        topic={topic}
        onAttachSense={async (vocabularySenseId, displayOrder, note) => {
          await action(() =>
            call((token) =>
              adminApi.attach(token, topic.id, {
                vocabularySenseId,
                displayOrder,
                note,
              }),
            ),
          );
        }}
      />

      <TopicAutoMediaModal
        open={autoMediaOpen}
        onOpenChange={(nextOpen) => {
          setAutoMediaOpen(nextOpen);
          if (!nextOpen && hasAttachedMedia.current) {
            hasAttachedMedia.current = false;
            void action(async () => {});
          }
        }}
        topic={topic}
        onMediaAttached={() => {
          hasAttachedMedia.current = true;
        }}
      />

      {/* Empty State */}
      {vocabulary.length === 0 && (
        <div className="space-y-3 rounded-2xl border border-dashed border-border/80 bg-muted/20 p-8 text-center">
          <BookOpen className="mx-auto size-8 text-text-muted" aria-hidden />
          <div className="space-y-1">
            <h3 className="text-base font-bold text-foreground">
              Chưa có nghĩa được liên kết
            </h3>
            <p className="text-xs text-text-muted max-w-md mx-auto">
              Chủ đề cần ít nhất 5 nghĩa từ vựng cùng cấp độ CEFR (
              {topic.cefrLevel}) và có đầy đủ ảnh/audio đã duyệt trước khi có
              thể xuất bản.
            </p>
          </div>
          <Button
            type="button"
            disabled={disabled}
            onClick={() => setPickerOpen(true)}
            className={`${primaryButton} text-xs gap-1.5 mx-auto`}
          >
            <FolderPlus className="size-4" aria-hidden />
            <span>Thêm từ / nghĩa đầu tiên</span>
          </Button>
        </div>
      )}

      {/* Toolbar & Filters (visible when there are vocabulary senses) */}
      {vocabulary.length > 0 && (
        <div className="space-y-3">
          {/* Quick Metrics & Summary Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs bg-muted/30 border border-border/60 rounded-xl px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-semibold text-foreground">
                Tổng cộng: {vocabulary.length} nghĩa
              </span>
              <span className="text-border">|</span>
              <span className="inline-flex items-center gap-1 text-text-muted">
                <ImageIcon className="size-3.5 text-success" aria-hidden />
                <span>Ảnh:</span>
                <span className="font-medium text-foreground">
                  {withApprovedImage}/{vocabulary.length}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 text-text-muted">
                <Volume2 className="size-3.5 text-success" aria-hidden />
                <span>Audio:</span>
                <span className="font-medium text-foreground">
                  {withApprovedAudio}/{vocabulary.length}
                </span>
              </span>
              {cefrMismatchCount > 0 && (
                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                  <AlertTriangle className="size-3.5" aria-hidden />
                  <span>{cefrMismatchCount} khác CEFR</span>
                </span>
              )}
            </div>

            {/* View Mode Toggle Buttons */}
            <div className="flex items-center gap-1 bg-surface border border-border/80 rounded-lg p-0.5 shadow-2xs">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  viewMode === 'table'
                    ? 'bg-primary text-primary-foreground shadow-2xs'
                    : 'text-text-muted hover:text-foreground'
                }`}
                title="Hiển thị dạng bảng gọn gàng"
              >
                <TableProperties className="size-3.5" aria-hidden />
                <span>Dạng bảng</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  viewMode === 'cards'
                    ? 'bg-primary text-primary-foreground shadow-2xs'
                    : 'text-text-muted hover:text-foreground'
                }`}
                title="Hiển thị dạng thẻ chi tiết"
              >
                <LayoutGrid className="size-3.5" aria-hidden />
                <span>Dạng thẻ</span>
              </button>
            </div>
          </div>

          {/* Search, Filter Pills, and Sort Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1 min-w-[240px] max-w-md">
              <Search
                aria-hidden
                className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-text-muted pointer-events-none"
              />
              <Input
                type="text"
                placeholder="Tìm từ vựng, nghĩa tiếng Việt, ID, ghi chú..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-8 h-8.5 text-xs bg-surface"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Xóa tìm kiếm"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-text-muted hover:text-foreground p-0.5"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            {/* Filter Pills and Sort Select */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Filter Pills */}
              <div className="flex items-center gap-1 text-xs">
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className={`px-2.5 py-1 rounded-full font-medium transition-colors ${
                    filter === 'all'
                      ? 'bg-primary/15 text-primary border border-primary/30'
                      : 'bg-muted/40 text-text-muted hover:bg-muted border border-transparent'
                  }`}
                >
                  Tất cả ({vocabulary.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilter('missing_media')}
                  className={`px-2.5 py-1 rounded-full font-medium transition-colors ${
                    filter === 'missing_media'
                      ? 'bg-primary/15 text-primary border border-primary/30'
                      : 'bg-muted/40 text-text-muted hover:bg-muted border border-transparent'
                  }`}
                >
                  Thiếu media ({missingMediaCount})
                </button>
                {cefrMismatchCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilter('mismatch_cefr')}
                    className={`px-2.5 py-1 rounded-full font-medium transition-colors ${
                      filter === 'mismatch_cefr'
                        ? 'bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/40'
                        : 'bg-muted/40 text-text-muted hover:bg-muted border border-transparent'
                    }`}
                  >
                    Khác CEFR ({cefrMismatchCount})
                  </button>
                )}
              </div>

              {/* Sort Selector */}
              <div className="flex items-center gap-1.5 text-xs">
                <NativeSelect
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(
                      e.target.value as
                        'order_asc' | 'order_desc' | 'alphabetical',
                    )
                  }
                  className="h-8 text-xs py-0 pl-2 pr-7 bg-surface min-w-[130px]"
                  aria-label="Sắp xếp danh sách nghĩa"
                >
                  <option value="order_asc">Thứ tự tăng dần</option>
                  <option value="order_desc">Thứ tự giảm dần</option>
                  <option value="alphabetical">Từ vựng (A-Z)</option>
                </NativeSelect>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* No matching results in current filter */}
      {vocabulary.length > 0 && filteredLinks.length === 0 && (
        <div className="rounded-xl border border-dashed border-border/80 bg-muted/20 p-6 text-center space-y-2">
          <p className="text-xs text-text-muted">
            Không tìm thấy nghĩa từ vựng nào khớp với bộ lọc hiện tại.
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setSearchQuery('');
              setFilter('all');
            }}
            className="text-xs h-7 px-3"
          >
            Đặt lại bộ lọc
          </Button>
        </div>
      )}

      {/* Content Display: Table View (Default) */}
      {viewMode === 'table' && filteredLinks.length > 0 && (
        <div className="rounded-2xl border border-border/80 bg-surface shadow-xs overflow-hidden w-full">
          <div className="overflow-x-auto w-full">
            <div className="min-w-[760px]">
              {/* Table Header Row */}
              <div className="grid grid-cols-[64px_minmax(200px,2fr)_130px_minmax(160px,1.5fr)_64px] gap-3 px-4 py-2.5 bg-muted/40 border-b border-border/60 text-xs font-semibold text-text-muted select-none items-center">
                <div className="text-center font-medium">Thứ tự</div>
                <div>Từ vựng & Nghĩa tiếng Việt</div>
                <div>Media & Trạng thái</div>
                <div>Ghi chú nội bộ</div>
                <div className="text-center font-medium">Thao tác</div>
              </div>

              {/* Table Body Rows */}
              <div className="divide-y divide-border/40">
                {filteredLinks.map((link) => (
                  <TopicSenseRow
                    key={link.vocabularySenseId}
                    link={link}
                    topic={topic}
                    disabled={disabled}
                    action={action}
                    call={call}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Content Display: Card View (Optional Toggle) */}
      {viewMode === 'cards' && filteredLinks.length > 0 && (
        <div className="space-y-4">
          {filteredLinks.map((link) => (
            <TopicSenseCard
              key={link.vocabularySenseId}
              link={link}
              topic={topic}
              disabled={disabled}
              action={action}
              call={call}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function Entries() {
  const call = useAdmin();
  const router = useRouter();
  const [query, setQuery] = useState({ search: '', status: '', page: 1 });
  const load = useCallback(
    () => call((token) => adminApi.entries(token, { ...query, limit: 20 })),
    [call, query],
  );
  const result = useResource(load, 'admin-entries');

  return (
    <div className="space-y-6">
      <PageHeading step="Content Studio" title="Từ & nghĩa">
        <p>
          Một từ có thể có nhiều nghĩa và CEFR khác nhau. Nội dung do biên tập
          viên cung cấp.
        </p>
      </PageHeading>

      <EditorForm
        title="Tạo từ mới"
        fields={entryFields}
        onSave={async (input) => {
          const { data } = await call((token) =>
            adminApi.createEntry(token, input),
          );
          router.push(`/admin/content/entries/${encodeURIComponent(data.id)}`);
        }}
      />

      <Card asChild>
        <form
          className="flex flex-wrap items-end gap-4 rounded-2xl border border-border/70 bg-surface/90 p-5 shadow-xs"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            setQuery({
              search: String(data.get('search') ?? ''),
              status: String(data.get('status') ?? ''),
              page: 1,
            });
          }}
        >
          <div className="space-y-1.5 min-w-44 flex-1">
            <Label
              htmlFor="entries-filter-search"
              className="text-xs font-bold uppercase tracking-wider text-text-muted"
            >
              Tìm từ
            </Label>
            <Input
              id="entries-filter-search"
              className={inputClass}
              name="search"
              maxLength={100}
              placeholder="Nhập từ hoặc cụm từ…"
            />
          </div>
          <div className="space-y-1.5 min-w-36">
            <Label
              htmlFor="entries-filter-status"
              className="text-xs font-bold uppercase tracking-wider text-text-muted"
            >
              Trạng thái từ
            </Label>
            <NativeSelect
              id="entries-filter-status"
              className={inputClass}
              name="status"
            >
              <option value="">Tất cả</option>
              {['DRAFT', 'PUBLISHED', 'ARCHIVED'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </NativeSelect>
          </div>
          <Button className={`${secondaryButton} gap-2`}>
            <Filter aria-hidden className="size-4" />
            <span>Lọc từ</span>
          </Button>
        </form>
      </Card>

      <ResourceState {...result} retry={result.retry} />

      {result.data && (
        <>
          <div className="grid gap-5 md:grid-cols-2">
            {result.data.data.length === 0 ? (
              <div className="col-span-full">
                <EmptyState>Chưa có từ phù hợp.</EmptyState>
              </div>
            ) : (
              result.data.data.map((entry) => (
                <Card asChild key={entry.id}>
                  <article className="flex flex-col justify-between space-y-4 rounded-2xl border border-border/80 bg-surface p-6 shadow-xs transition-all hover:border-primary/40 hover:shadow-card">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <h2
                          className="break-words text-xl font-bold tracking-tight text-foreground"
                          lang="en"
                        >
                          {entry.headword}
                        </h2>
                        <StatusBadge status={entry.status} />
                      </div>

                      <ul className="space-y-1.5 rounded-xl border border-border/40 bg-muted/30 p-3 text-xs text-text-muted">
                        {entry.senses?.length ? (
                          entry.senses.map((sense) => (
                            <li className="break-words" key={sense.id}>
                              <strong className="text-foreground">
                                {sense.meaningVi}
                              </strong>{' '}
                              · {sense.cefrLevel} ·{' '}
                              <span className="font-mono text-[10px] opacity-70">
                                ID: {sense.id}
                              </span>
                            </li>
                          ))
                        ) : (
                          <li>Chưa có nghĩa liên kết</li>
                        )}
                      </ul>
                    </div>

                    <div className="border-t border-border/40 pt-3">
                      <Link
                        className={`${secondaryButton} w-full justify-between text-sm font-semibold`}
                        href={`/admin/content/entries/${encodeURIComponent(entry.id)}`}
                      >
                        <span className="flex items-center gap-1.5">
                          <Pencil aria-hidden className="size-4 text-primary" />
                          Biên tập từ & nghĩa
                        </span>
                      </Link>
                    </div>
                  </article>
                </Card>
              ))
            )}
          </div>
          <Pagination
            {...result.data.meta}
            onPage={(page) => setQuery({ ...query, page })}
          />
        </>
      )}
    </div>
  );
}

function EntryEditor({ id }: { id: string }) {
  const searchParams = useSearchParams();
  const topicIdParam = searchParams?.get('topicId') ?? undefined;
  const call = useAdmin();
  const load = useCallback(
    async () => (await call((token) => adminApi.entry(token, id))).data,
    [call, id],
  );
  const result = useResource(load, `admin-entry-${id}`);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const lock = useRef(false);

  async function action(operation: () => Promise<unknown>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      await operation();
      await load();
      result.retry();
    } catch (e) {
      setError(e);
      throw e;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <Link
        className={`${secondaryButton} gap-1.5`}
        href="/admin/content/entries"
      >
        <ArrowLeft aria-hidden className="size-4" />
        <span>Về danh sách từ</span>
      </Link>

      <PageHeading
        step="Content Studio / Từ & nghĩa"
        title="Biên tập từ & nghĩa"
      />

      <ResourceState {...result} retry={result.retry} />
      <AdminError error={error} context={{ entry: result.data }} />

      <p className="text-xs text-text-muted leading-relaxed">
        Gỡ xuất bản tất cả chủ đề đang dùng nội dung trước khi sửa hoặc lưu trữ.
        Máy chủ sẽ trả danh sách phụ thuộc khi bị chặn. Chỉnh sửa đưa từ/nghĩa
        về DRAFT; không tự xuất bản.
      </p>

      {result.data && (
        <EntryForms
          key={`${id}-${result.data.updatedAt}-${result.data.senses?.map((s) => `${s.id}:${s.updatedAt}`).join(',')}`}
          entry={result.data}
          topicId={topicIdParam}
          busy={busy}
          action={action}
        />
      )}
    </div>
  );
}

function EntryForms({
  entry,
  topicId,
  busy,
  action,
}: {
  entry: AdminEntry;
  topicId?: string;
  busy: boolean;
  action: (operation: () => Promise<unknown>) => Promise<void>;
}) {
  const call = useAdmin();
  const [enrichmentOpen, setEnrichmentOpen] = useState(false);
  const [enrichmentSenseId, setEnrichmentSenseId] = useState<
    string | undefined
  >();
  const defaultCefr = entry.senses?.length
    ? entry.senses[0].cefrLevel
    : undefined;

  return (
    <div className="space-y-6">
      <Card className="space-y-4 rounded-2xl border border-border/80 bg-surface/90 p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/40 pb-3">
          <div className="flex items-center gap-3">
            <StatusBadge status={entry.status} />
            <span className="font-mono text-xs text-text-muted">
              ID từ: {entry.id}
            </span>
          </div>

          <Button
            type="button"
            className={`${secondaryButton} gap-2 text-xs font-semibold shadow-xs`}
            onClick={() => {
              setEnrichmentSenseId(undefined);
              setEnrichmentOpen(true);
            }}
            disabled={busy}
          >
            <Sparkles aria-hidden className="size-4 text-primary" />
            <span>Tra cứu từ điển & CEFR</span>
          </Button>
        </div>

        <EditorForm
          title="Thông tin từ"
          context={{ entry }}
          fields={[
            ...entryFields,
            {
              name: 'pronunciationAudioId',
              label: 'Audio phát âm',
              kind: 'media',
              mediaType: 'AUDIO',
              mediaTitle: 'Phát âm tiếng Anh',
              mediaPickerTitle: 'Chọn audio phát âm',
              mediaDescription:
                'Âm thanh phát âm chuẩn cho từ này. Chọn từ thư viện, tạo TTS hoặc tải lên tệp âm thanh (MP3, WAV, OGG, M4A).',
              mediaContextHint: `Phát âm cho từ: ${entry.headword}`,
              mediaContext: {
                entryId: entry.id,
                headword: entry.headword,
              },
              nullable: true,
              colSpan: 'full',
            },
          ]}
          initial={{ ...entry }}
          disabled={busy}
          onSave={(input) =>
            action(() =>
              call((token) => adminApi.patchEntry(token, entry.id, input)),
            )
          }
        />

        <div className="pt-2">
          <ConfirmAction
            label="Lưu trữ từ"
            description="Lưu trữ từ và giữ nghĩa/lịch sử. Chủ đề phụ thuộc phải được gỡ xuất bản trước."
            disabled={busy || entry.status === 'ARCHIVED'}
            context={{ entry }}
            onConfirm={() =>
              action(() =>
                call((token) => adminApi.archiveEntry(token, entry.id)),
              )
            }
          />
        </div>
      </Card>

      <div className="space-y-6 border-t border-border/60 pt-6">
        <EditorForm
          title="Thêm nghĩa mới"
          context={{ entry }}
          fields={senseFields}
          initial={defaultCefr ? { cefrLevel: defaultCefr } : {}}
          disabled={busy || entry.status === 'ARCHIVED'}
          onSave={(input) =>
            action(() =>
              call((token) => adminApi.createSense(token, entry.id, input)),
            )
          }
        />

        {!entry.senses?.length && (
          <p className="rounded-xl border border-border/60 bg-muted/30 p-4 text-sm text-text-muted">
            Chưa có nghĩa. Mỗi nghĩa sẽ có CEFR và ảnh riêng.
          </p>
        )}

        {entry.senses?.map((sense) => (
          <SenseForm
            key={`${sense.id}-${sense.updatedAt}`}
            sense={sense}
            entry={entry}
            busy={busy}
            action={action}
            onEnrich={(senseId) => {
              setEnrichmentSenseId(senseId);
              setEnrichmentOpen(true);
            }}
          />
        ))}
      </div>

      <EnrichmentModal
        open={enrichmentOpen}
        onOpenChange={setEnrichmentOpen}
        entry={entry}
        topicId={topicId}
        initialSenseId={enrichmentSenseId}
        onSuccess={() => action(async () => {})}
      />
    </div>
  );
}

function SenseForm({
  sense,
  entry,
  busy,
  action,
  onEnrich,
}: {
  sense: AdminSense;
  entry: AdminEntry;
  busy: boolean;
  action: (operation: () => Promise<unknown>) => Promise<void>;
  onEnrich: (senseId: string) => void;
}) {
  const call = useAdmin();

  return (
    <Card asChild>
      <section className="space-y-4 rounded-2xl border border-border/80 bg-surface p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/40 pb-3">
          <div className="flex items-center gap-3">
            <StatusBadge status={sense.status} />
            <span className="font-mono text-xs text-text-muted">
              ID nghĩa: {sense.id}
            </span>
          </div>

          <Button
            type="button"
            className={`${secondaryButton} gap-1.5 text-xs font-semibold shadow-xs`}
            onClick={() => onEnrich(sense.id)}
            disabled={busy}
          >
            <Sparkles aria-hidden className="size-3.5 text-primary" />
            <span>Làm giàu nghĩa này</span>
          </Button>
        </div>

        <p className="break-all font-mono text-xs text-text-muted">
          ID nghĩa để liên kết: {sense.id}
        </p>

        <EditorForm
          title={`Nghĩa: ${sense.meaningVi}`}
          fields={[
            ...senseFields,
            {
              name: 'imageMediaId',
              label: 'Hình ảnh minh họa nét nghĩa',
              kind: 'media',
              mediaType: 'IMAGE',
              mediaTitle: 'Hình ảnh minh họa nét nghĩa',
              mediaPickerTitle: 'Chọn hình minh họa nghĩa',
              mediaDescription: `Hình ảnh cần mô tả phù hợp nét nghĩa cụ thể "${sense.meaningVi}", không đơn thuần khớp headword.`,
              mediaContextHint: `Minh họa cho nét nghĩa: ${sense.meaningVi}`,
              mediaContext: {
                entryId: entry.id,
                headword: entry.headword,
                senseId: sense.id,
                meaningVi: sense.meaningVi,
                definitionEn: sense.definitionEn || undefined,
              },
              nullable: true,
              colSpan: 'full',
            },
          ]}
          initial={{ ...sense }}
          disabled={busy}
          onSave={(input) =>
            action(() =>
              call((token) => adminApi.patchSense(token, sense.id, input)),
            )
          }
        />

        <div className="pt-2">
          <ConfirmAction
            label={`Lưu trữ nghĩa ${sense.meaningVi}`}
            description="Giữ lại nghĩa và lịch sử, nhưng ngừng sử dụng trong nội dung xuất bản. Máy chủ kiểm tra các chủ đề phụ thuộc."
            disabled={busy || sense.status === 'ARCHIVED'}
            onConfirm={() =>
              action(() =>
                call((token) => adminApi.archiveSense(token, sense.id)),
              )
            }
          />
        </div>
      </section>
    </Card>
  );
}

function MediaStudio() {
  const call = useAdmin();
  const [query, setQuery] = useState({
    search: '',
    type: '',
    status: '',
    page: 1,
  });
  const [searchInput, setSearchInput] = useState('');
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [cleanupModalOpen, setCleanupModalOpen] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const [feedback, setFeedback] = useState<{
    id: string;
    message: string;
  } | null>(null);

  // Debounce search input (300ms)
  useEffect(() => {
    const trimmed = searchInput.trim();
    const timer = setTimeout(() => {
      setQuery((prev) => {
        if (prev.search === trimmed) return prev;
        return { ...prev, search: trimmed, page: 1 };
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const load = useCallback(
    () => call((token) => adminApi.media(token, { ...query, limit: 20 })),
    [call, query],
  );
  const result = useResource(load, 'admin-media');
  const [, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  async function action(operation: () => Promise<unknown>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await operation();
      await load();
      result.retry();
      setRevision((value) => value + 1);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchInput.trim();
    setQuery((prev) => ({ ...prev, search: trimmed, page: 1 }));
  };

  const handleTypeChange = (newType: string) => {
    setQuery((prev) => ({ ...prev, type: newType, page: 1 }));
  };

  const handleStatusChange = (newStatus: string) => {
    setQuery((prev) => ({ ...prev, status: newStatus, page: 1 }));
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setQuery({ search: '', type: '', status: '', page: 1 });
  };

  const hasActiveFilters = Boolean(query.search || query.type || query.status);

  return (
    <div className="space-y-6">
      <PageHeading step="Content Studio" title="Media & duyệt metadata">
        <p>
          Quản lý hình ảnh và âm thanh cho bài học. Upload tệp hoặc đăng ký
          metadata từ nguồn bên ngoài, kiểm duyệt bản quyền trước khi xuất bản.
        </p>
      </PageHeading>

      {/* Creation & Action Toolbar */}
      <Card asChild>
        <section
          aria-label="Thêm media & tải tệp"
          className="min-w-0 rounded-2xl border border-border/80 bg-surface p-4 sm:p-5 shadow-xs space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/40 pb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <UploadCloud className="size-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-bold text-foreground truncate">
                  Thêm media & tải tệp
                </h2>
                <p className="text-xs text-text-muted">
                  Tệp tải lên hoặc metadata mới mặc định ở trạng thái DRAFT cho
                  đến khi được duyệt.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="outline"
                className={`${secondaryButton} text-xs gap-1.5 h-9 min-h-9`}
                onClick={() => setCleanupModalOpen(true)}
              >
                <RotateCcw className="size-3.5" aria-hidden />
                <span>Tìm phiên upload cần dọn</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                className={`${secondaryButton} text-xs gap-1.5 h-9 min-h-9 cursor-pointer`}
                onClick={() => setCreateModalOpen(true)}
              >
                <FilePlus2 className="size-3.5" aria-hidden />
                <span>Tạo metadata media</span>
              </Button>
              <Button
                type="button"
                className={`${primaryButton} text-xs gap-1.5 h-9 min-h-9 cursor-pointer`}
                aria-label="Tải tệp ảnh / âm thanh (Mở tải tệp)"
                onClick={() => setShowUpload((prev) => !prev)}
              >
                <UploadCloud className="size-3.5" aria-hidden />
                <span>
                  {showUpload ? 'Đóng tải tệp' : 'Tải tệp ảnh / âm thanh'}
                </span>
              </Button>
            </div>
          </div>

          {/* Legal / copyright notice - compact */}
          <div className="flex items-start gap-2.5 rounded-xl border border-primary/20 bg-primary/5 p-3 text-xs text-text-muted leading-relaxed">
            <Info className="size-4 text-primary shrink-0 mt-0.5" aria-hidden />
            <p>
              <strong className="text-foreground">Lưu ý kiểm duyệt:</strong> Tải
              media thành công chưa chứng minh quyền sử dụng. Người quản trị cần
              kiểm tra nguồn, bản quyền và giấy phép trước khi bấm Duyệt.
            </p>
          </div>

          {/* Expandable Media Upload Panel */}
          {showUpload && (
            <div className="pt-2 border-t border-border/40 min-w-0">
              <MediaUpload
                autoOpen
                onUploaded={() => {
                  result.retry();
                  setRevision((value) => value + 1);
                }}
              />
            </div>
          )}
        </section>
      </Card>

      {feedback && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-success/30 bg-success/10 p-4 text-sm font-semibold text-success shadow-2xs"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2
              aria-hidden
              className="size-5 shrink-0 text-success"
            />
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Đóng thông báo"
            className="text-success hover:text-success/80 cursor-pointer"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      )}

      {/* Multi-field Search and Filter Bar */}
      <Card asChild>
        <section
          aria-label="Tìm kiếm và lọc media"
          className="rounded-2xl border border-border/80 bg-surface p-4 sm:p-5 shadow-xs space-y-4 min-w-0"
        >
          <form
            onSubmit={handleSearchSubmit}
            className="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0"
          >
            {/* Search Input with Debounce & Clear button */}
            <div className="relative flex-1 min-w-[200px] w-full sm:w-auto">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-muted"
                aria-hidden
              />
              <Input
                id="media-search-input"
                name="search"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Tìm theo ID, mô tả, giọng đọc, nguồn, giấy phép..."
                aria-label="Tìm kiếm media đa trường"
                className={`${inputClass} pl-9 pr-9 h-11 text-sm`}
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setQuery((prev) => ({ ...prev, search: '', page: 1 }));
                  }}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-foreground cursor-pointer"
                >
                  <X className="size-4" aria-hidden />
                </button>
              )}
            </div>

            {/* Type & Status Filters */}
            <div className="grid grid-cols-2 sm:flex sm:items-center gap-2.5 w-full sm:w-auto">
              <div className="space-y-1 min-w-0">
                <Label htmlFor="media-filter-type" className="sr-only">
                  Loại media
                </Label>
                <NativeSelect
                  id="media-filter-type"
                  name="type"
                  value={query.type}
                  onChange={(e) => handleTypeChange(e.target.value)}
                  className={`${inputClass} h-11 w-full sm:w-36`}
                >
                  <option value="">Tất cả loại</option>
                  <option value="IMAGE">IMAGE</option>
                  <option value="AUDIO">AUDIO</option>
                </NativeSelect>
              </div>

              <div className="space-y-1 min-w-0">
                <Label htmlFor="media-filter-status" className="sr-only">
                  Trạng thái media
                </Label>
                <NativeSelect
                  id="media-filter-status"
                  name="status"
                  value={query.status}
                  onChange={(e) => handleStatusChange(e.target.value)}
                  className={`${inputClass} h-11 w-full sm:w-40`}
                >
                  <option value="">Tất cả trạng thái</option>
                  <option value="DRAFT">DRAFT</option>
                  <option value="APPROVED">APPROVED</option>
                  <option value="ARCHIVED">ARCHIVED</option>
                </NativeSelect>
              </div>
            </div>

            {/* Filter / Reset Buttons */}
            <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
              <Button
                type="submit"
                className={`${secondaryButton} h-11 gap-2 flex-1 sm:flex-initial`}
              >
                <Filter aria-hidden className="size-4" />
                <span>Lọc media</span>
              </Button>
              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={handleResetFilters}
                  className="h-11 text-xs text-text-muted hover:text-foreground shrink-0 gap-1.5"
                >
                  <RotateCcw className="size-3.5" aria-hidden />
                  <span>Đặt lại</span>
                </Button>
              )}
            </div>
          </form>

          {/* Active filters badges & count */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs border-t border-border/40 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-text-muted font-medium">Bộ lọc:</span>
              {hasActiveFilters ? (
                <>
                  {query.search && (
                    <Badge
                      variant="secondary"
                      className="gap-1.5 font-normal py-1 px-2.5"
                    >
                      <span>
                        Từ khóa: <strong>{`"${query.search}"`}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchInput('');
                          setQuery((prev) => ({
                            ...prev,
                            search: '',
                            page: 1,
                          }));
                        }}
                        aria-label="Xóa bộ lọc từ khóa"
                        className="text-text-muted hover:text-foreground cursor-pointer"
                      >
                        <X className="size-3" aria-hidden />
                      </button>
                    </Badge>
                  )}
                  {query.type && (
                    <Badge
                      variant="secondary"
                      className="gap-1.5 font-normal py-1 px-2.5"
                    >
                      <span>
                        Loại: <strong>{query.type}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleTypeChange('')}
                        aria-label="Xóa bộ lọc loại"
                        className="text-text-muted hover:text-foreground cursor-pointer"
                      >
                        <X className="size-3" aria-hidden />
                      </button>
                    </Badge>
                  )}
                  {query.status && (
                    <Badge
                      variant="secondary"
                      className="gap-1.5 font-normal py-1 px-2.5"
                    >
                      <span>
                        Trạng thái: <strong>{query.status}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => handleStatusChange('')}
                        aria-label="Xóa bộ lọc trạng thái"
                        className="text-text-muted hover:text-foreground cursor-pointer"
                      >
                        <X className="size-3" aria-hidden />
                      </button>
                    </Badge>
                  )}
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="text-xs text-primary hover:underline ml-1 cursor-pointer font-medium"
                  >
                    Xóa tất cả
                  </button>
                </>
              ) : (
                <span className="text-text-muted italic">
                  Mặc định (tất cả)
                </span>
              )}
            </div>

            {result.data && (
              <div className="flex items-center gap-2 font-medium text-text-muted shrink-0">
                <Layers className="size-4 text-primary" aria-hidden />
                <span>Tổng số:</span>
                <Badge
                  variant="outline"
                  className="font-mono font-bold text-foreground"
                >
                  {result.data.meta.total} tệp
                </Badge>
              </div>
            )}
          </div>
        </section>
      </Card>

      <ResourceState {...result} retry={result.retry} />

      {result.data && (
        <>
          {result.data.data.length === 0 &&
            (hasActiveFilters ? (
              <EmptyState>
                <div className="space-y-3 text-center">
                  <p className="font-semibold text-foreground">
                    Không tìm thấy media phù hợp với bộ lọc hiện tại.
                  </p>
                  <p className="text-xs text-text-muted max-w-sm mx-auto">
                    Thử tìm kiếm với từ khóa khác hoặc xóa bớt các điều kiện lọc
                    loại / trạng thái.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleResetFilters}
                    className={`${secondaryButton} text-xs gap-1.5 mx-auto`}
                  >
                    <RotateCcw className="size-3.5" aria-hidden />
                    <span>Đặt lại tất cả bộ lọc</span>
                  </Button>
                </div>
              </EmptyState>
            ) : (
              <EmptyState>Chưa có media phù hợp.</EmptyState>
            ))}
          <div className="space-y-6">
            {result.data.data.map((media) => (
              <MediaCard
                key={`${media.id}-${media.updatedAt}`}
                media={media}
                busy={busy}
                action={action}
              />
            ))}
          </div>
          <Pagination
            {...result.data.meta}
            onPage={(page) => setQuery({ ...query, page })}
          />
        </>
      )}

      {/* Modals */}
      <MediaCreateModal
        open={createModalOpen}
        onOpenChange={setCreateModalOpen}
        onSuccess={(created) => {
          result.retry();
          setRevision((value) => value + 1);
          setFeedback({
            id: created.id,
            message: `Đã tạo metadata cho media ${created.id} thành công!`,
          });
        }}
      />

      <MediaCleanupModal
        open={cleanupModalOpen}
        onOpenChange={setCleanupModalOpen}
      />
    </div>
  );
}

function MediaCard({
  media,
  busy,
  action,
}: {
  media: AdminMedia;
  busy: boolean;
  action: (operation: () => Promise<unknown>) => Promise<void>;
}) {
  const call = useAdmin();
  const [preview, setPreview] = useState(false);
  const [failed, setFailed] = useState(false);
  const [privateUrl, setPrivateUrl] = useState<string | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [previewError, setPreviewError] = useState<unknown>();
  const [copied, setCopied] = useState(false);
  const url = safeMediaUrl(media.publicUrl) ?? privateUrl;

  async function loadPreview() {
    if (previewBusy) return;
    setPreviewBusy(true);
    setPreviewError(undefined);
    try {
      if (media.storageProvider)
        setPrivateUrl(
          (await call((token) => uploadApi.preview(token, media.id))).data.url,
        );
      setFailed(false);
      setPreview(true);
    } catch (error) {
      setPreviewError(error);
    } finally {
      setPreviewBusy(false);
    }
  }

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(media.id);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback if clipboard API is constrained
    }
  };

  const isImage = media.type === 'IMAGE';
  const Icon = isImage ? ImageIcon : Volume2;
  const friendlyTitle = isImage
    ? media.altText || media.source || `Ảnh · ${media.id.slice(0, 8)}…`
    : media.accent && media.locale
      ? `${media.locale} (${media.accent})`
      : media.locale
        ? `Audio · ${media.locale}`
        : media.source
          ? `Audio · ${media.source}`
          : `Âm thanh · ${media.id.slice(0, 8)}…`;

  return (
    <Card asChild>
      <article className="min-w-0 space-y-5 rounded-2xl border border-border/80 bg-surface p-4 sm:p-6 lg:p-7 shadow-xs hover:border-primary/30 transition-colors overflow-hidden">
        {/* Card Header */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-border/40 pb-4 min-w-0">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary mt-0.5">
              <Icon className="size-5" aria-hidden />
            </span>
            <div className="space-y-1 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold tracking-tight text-foreground break-words min-w-0">
                  {friendlyTitle}
                </h2>
                <Badge
                  variant="outline"
                  className="text-[11px] font-mono text-text-muted shrink-0"
                >
                  {media.storageProvider ? 'R2 Storage' : 'HTTPS ngoài'}
                </Badge>
              </div>

              {/* Technical identifier string with 1-click copy */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono text-text-muted font-bold break-all">
                  {media.type} · {media.id}
                </span>
                <button
                  type="button"
                  onClick={copyId}
                  aria-label={`Sao chép ID media ${media.id}`}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-text-muted hover:bg-muted hover:text-foreground transition-colors cursor-pointer border border-border/60"
                >
                  {copied ? (
                    <>
                      <Check className="size-3 text-success" aria-hidden />
                      <span className="text-success font-semibold">
                        Đã sao chép
                      </span>
                    </>
                  ) : (
                    <>
                      <Copy className="size-3" aria-hidden />
                      <span>Sao chép ID</span>
                    </>
                  )}
                </button>
              </div>

              <p className="text-xs text-text-muted">
                Người duyệt:{' '}
                <strong className="text-foreground">
                  {media.reviewedById ?? 'Chưa duyệt'}
                </strong>{' '}
                · Thời điểm:{' '}
                {media.reviewedAt ? (
                  <time dateTime={media.reviewedAt}>
                    {new Date(media.reviewedAt).toLocaleString('vi-VN')}
                  </time>
                ) : (
                  '—'
                )}
              </p>
            </div>
          </div>

          <div className="shrink-0 self-start">
            <StatusBadge status={media.status} />
          </div>
        </div>

        {media.rejectionReason && (
          <div className="rounded-xl border border-error/30 bg-error/10 p-3.5 text-xs font-medium text-error flex items-start gap-2 min-w-0">
            <CircleAlert className="size-4 shrink-0 mt-0.5" aria-hidden />
            <span className="break-words">
              Lý do từ chối / thu hồi: {media.rejectionReason}
            </span>
          </div>
        )}

        {/* Content: 1 column on mobile (< 1024px), 2 columns on lg */}
        <div className="grid gap-6 grid-cols-1 lg:grid-cols-12 items-start min-w-0">
          {/* Left Column: Preview & Review */}
          <div className="space-y-4 lg:col-span-5 flex flex-col justify-between h-full min-w-0">
            <div className="space-y-3.5 min-w-0">
              {/* Preview Box */}
              <div className="rounded-xl border border-border/60 bg-muted/20 p-4 min-h-52 flex flex-col items-center justify-center text-center min-w-0 overflow-hidden">
                {!url && !media.storageProvider ? (
                  <div className="space-y-2 p-3 text-text-muted">
                    <AlertTriangle
                      className="size-8 mx-auto text-amber-600/80"
                      aria-hidden
                    />
                    <p className="text-xs font-medium">
                      Không thể xem trước: thiếu URL HTTPS an toàn.
                    </p>
                  </div>
                ) : !preview || failed ? (
                  <div className="space-y-3 p-2">
                    <div className="flex size-14 mx-auto items-center justify-center rounded-2xl bg-primary/10 text-primary">
                      {isImage ? (
                        <ImageIcon className="size-7" aria-hidden />
                      ) : (
                        <Volume2 className="size-7" aria-hidden />
                      )}
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs text-text-muted">
                        {isImage
                          ? 'Ảnh chưa tải bản xem trước'
                          : 'Âm thanh chưa tải bản nghe thử'}
                      </p>
                      <Button
                        className={`${secondaryButton} gap-2 text-xs mx-auto`}
                        disabled={previewBusy}
                        onClick={() => void loadPreview()}
                      >
                        <ImagePlay aria-hidden className="size-4" />
                        <span>
                          {failed
                            ? 'Thử lại bản xem trước'
                            : media.storageProvider
                              ? 'Tải bản xem trước riêng tư'
                              : 'Tải bản xem trước'}
                        </span>
                      </Button>
                    </div>
                  </div>
                ) : media.type === 'IMAGE' ? (
                  <div className="overflow-hidden rounded-xl border border-border/60 bg-surface/80 p-2 max-w-full w-full">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={privateUrl ?? url ?? undefined}
                      alt={media.altText || 'Media đang chờ biên tập mô tả'}
                      referrerPolicy="no-referrer"
                      className="max-h-60 max-w-full rounded-lg object-contain mx-auto"
                      onError={() => setFailed(true)}
                    />
                  </div>
                ) : (
                  <div className="rounded-xl border border-border/60 bg-surface p-4 w-full min-w-0">
                    <audio
                      controls
                      preload="metadata"
                      aria-label={`Nghe thử media ${media.id}`}
                      src={privateUrl ?? url ?? undefined}
                      onError={() => setFailed(true)}
                      className="w-full"
                    />
                  </div>
                )}
              </div>

              <AdminError error={previewError} />

              {failed && (
                <p
                  role="status"
                  className="text-xs font-semibold text-error flex items-center gap-1.5 justify-center"
                >
                  <CircleAlert className="size-3.5 shrink-0" aria-hidden />
                  <span>
                    Không tải được media. Kiểm tra URL và quyền truy cập.
                  </span>
                </p>
              )}

              <p className="text-[11px] text-text-muted text-center leading-relaxed">
                Xem trước sẽ kết nối tới máy chủ chứa media. Không xác minh giấy
                phép hoặc độ phù hợp bằng thao tác tải.
              </p>

              {/* Provenance & Storage Info */}
              <div className="grid gap-1.5 text-xs text-text-muted font-mono rounded-xl border border-border/50 bg-muted/30 p-3.5 min-w-0 [overflow-wrap:anywhere]">
                <p className="break-all">
                  URL: {media.publicUrl ?? 'Chưa có'} · Storage key:{' '}
                  {media.storageKey ?? 'Chưa có'}
                </p>
                <p className="break-words font-sans">
                  Nguồn: {media.source ?? 'Chưa có'} · Ghi công:{' '}
                  {media.attribution ?? 'Chưa có'} · Giấy phép:{' '}
                  {media.license ?? 'Chưa có'}
                </p>
              </div>
            </div>

            {/* Review actions */}
            <div className="space-y-2.5 pt-2 border-t border-border/40 min-w-0">
              <p className="text-[11px] text-text-muted leading-relaxed">
                Xác nhận phê duyệt sau khi đã kiểm tra nội dung, bản quyền và
                giấy phép sử dụng.
              </p>
              <div className="flex flex-wrap gap-2.5">
                <ConfirmAction
                  label="Duyệt"
                  ariaLabel={`Duyệt media ${media.id}`}
                  disabled={busy || media.status !== 'DRAFT'}
                  description="Tôi đã kiểm tra nội dung, nguồn, ghi công, giấy phép và quyền sử dụng. Duyệt là xác nhận của con người; máy chủ kiểm tra metadata nhưng không tự xác minh bản quyền hoặc URL."
                  onConfirm={() =>
                    action(() =>
                      call((token) => adminApi.approveMedia(token, media.id)),
                    )
                  }
                />
                <ConfirmAction
                  label="Từ chối"
                  ariaLabel={`Từ chối media ${media.id}`}
                  reason
                  disabled={busy}
                  description="Media chuyển sang ARCHIVED kèm lý do. Phải gỡ xuất bản các chủ đề đang dùng trước; máy chủ có thể từ chối khi còn phụ thuộc."
                  onConfirm={(reason) =>
                    action(() =>
                      call((token) =>
                        adminApi.rejectMedia(token, media.id, reason),
                      ),
                    )
                  }
                />
              </div>
            </div>
          </div>

          {/* Right Column: Metadata Edit Form */}
          <div className="space-y-3 lg:col-span-7 min-w-0">
            <EditorForm
              title={`Metadata ${media.id.length > 12 ? `${media.id.slice(0, 12)}...` : media.id}`}
              fields={
                media.storageProvider
                  ? mediaFields.filter(
                      (field) =>
                        !['publicUrl', 'storageKey', 'mimeType'].includes(
                          field.name,
                        ),
                    )
                  : mediaFields
              }
              initial={{ ...media }}
              disabled={busy || media.status === 'APPROVED'}
              onSave={(input: AdminInput) =>
                action(() =>
                  call((token) => adminApi.patchMedia(token, media.id, input)),
                )
              }
            />

            <p className="text-xs text-text-muted leading-relaxed px-1">
              APPROVED không thể sửa trực tiếp: cần từ chối/thu hồi trước, gỡ
              xuất bản các chủ đề phụ thuộc, sửa về DRAFT rồi duyệt lại.
              ARCHIVED kèm lý do là trạng thái từ chối của API.
            </p>
          </div>
        </div>
      </article>
    </Card>
  );
}
