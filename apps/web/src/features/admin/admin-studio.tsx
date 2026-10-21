'use client';

import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';

import { useCallback, useRef, useState } from 'react';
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
  Volume2,
  Layers,
  AlertTriangle,
} from 'lucide-react';
import { BulkImportStudio } from './bulk-import/bulk-import-studio';
import { EnrichmentModal } from './enrichment/enrichment-modal';
import { TopicCoverManager } from './topic-cover-manager';
import { TopicSensePickerModal } from './topic-sense-picker-modal';
import { TopicCreateModal } from './topic-create-modal';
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
                        <span className="text-xs text-text-muted">Sửa →</span>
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
  const disabled = busy || topic.status !== 'DRAFT';

  return (
    <section className="space-y-6 border-t border-border/60 pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
            <span>Nghĩa trong chủ đề</span>
            <Badge variant="outline" className="text-xs font-semibold">
              {topic.vocabulary?.length ?? 0} nghĩa
            </Badge>
          </h2>
          <p className="text-xs text-text-muted mt-1 leading-relaxed max-w-xl">
            Mỗi liên kết trỏ tới một nghĩa cụ thể. Chọn trực tiếp từ vựng có sẵn
            bằng bộ tìm kiếm tích hợp, không cần sao chép ID.
          </p>
        </div>

        <Button
          type="button"
          disabled={disabled}
          onClick={() => setPickerOpen(true)}
          className={`${primaryButton} gap-2 text-xs font-semibold shadow-xs`}
        >
          <FolderPlus className="size-4" aria-hidden />
          <span>+ Thêm từ / nghĩa vào chủ đề</span>
        </Button>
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

      {topic.vocabulary?.length === 0 && (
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

      {topic.vocabulary?.map((link) => (
        <Card asChild key={link.vocabularySenseId}>
          <article className="space-y-4 rounded-2xl border border-border/80 bg-surface p-6 shadow-xs">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border/40 pb-3">
              <p className="break-words text-lg font-bold text-foreground">
                {link.vocabularySense?.entry?.headword ?? 'Nghĩa'} —{' '}
                <span className="text-primary">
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
              {link.vocabularySense?.entry?.pronunciationAudio?.status ??
                'chưa có'}
            </p>

            <EditorForm
              title={`Thứ tự / ghi chú ${link.vocabularySense?.meaningVi ?? link.vocabularySenseId}`}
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
                label={`Bỏ liên kết ${link.vocabularySense?.meaningVi ?? link.vocabularySenseId}`}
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
      ))}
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
                        <span className="text-xs text-text-muted">Sửa →</span>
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
                'Âm thanh phát âm chuẩn cho từ này. Chọn từ thư viện hoặc tải lên tệp âm thanh (MP3, WAV, OGG).',
              mediaContextHint: `Phát âm cho từ: ${entry.headword}`,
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
  busy,
  action,
  onEnrich,
}: {
  sense: AdminSense;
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
  const [query, setQuery] = useState({ type: '', status: '', page: 1 });
  const load = useCallback(
    () => call((token) => adminApi.media(token, { ...query, limit: 20 })),
    [call, query],
  );
  const result = useResource(load, 'admin-media');
  const [revision, setRevision] = useState(0);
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

  return (
    <div className="space-y-6">
      <PageHeading step="Content Studio" title="Media & duyệt metadata">
        <p>
          Tải tệp vào storage S3-compatible riêng tư. Có thể nhập metadata cho
          media HTTPS bên ngoài đã có quyền sử dụng; storage key đơn lẻ chưa đủ
          để xuất bản.
        </p>
      </PageHeading>

      <div className="flex items-start gap-3 rounded-2xl border border-primary/20 bg-primary/5 p-4 text-xs text-text-muted leading-relaxed shadow-2xs">
        <Info className="size-4.5 text-primary shrink-0 mt-0.5" aria-hidden />
        <div className="space-y-0.5">
          <p className="font-semibold text-foreground">
            Quy định kiểm duyệt và bản quyền nội dung
          </p>
          <p>
            Tải được media không chứng minh quyền sử dụng. Người quản trị phải kiểm
            tra nội dung, nguồn, ghi công và giấy phép, rồi duyệt riêng. Lưu
            metadata không đồng nghĩa với duyệt.
          </p>
        </div>
      </div>

      {/* Grid 2 cột cân đối cho 2 nguồn nạp media */}
      <div className="grid gap-6 lg:grid-cols-2 items-start">
        <div className="min-w-0">
          <MediaUpload
            onUploaded={() => {
              result.retry();
              setRevision((value) => value + 1);
            }}
          />
        </div>

        <div className="min-w-0">
          <EditorForm
            key={`create-${revision}`}
            title="Tạo metadata media"
            fields={[
              { name: 'type', label: 'Loại media', kind: 'type', required: true },
              ...mediaFields,
            ]}
            disabled={busy}
            onSave={(input) =>
              action(() => call((token) => adminApi.createMedia(token, input)))
            }
          />
        </div>
      </div>

      <Card asChild>
        <form
          className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-border/80 bg-surface p-5 shadow-xs"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            setQuery({
              type: String(data.get('type') ?? ''),
              status: String(data.get('status') ?? ''),
              page: 1,
            });
          }}
        >
          <div className="flex flex-wrap items-end gap-4 flex-1">
            <div className="space-y-1.5 min-w-36">
              <Label
                htmlFor="media-filter-type"
                className="text-xs font-bold uppercase tracking-wider text-text-muted"
              >
                Loại
              </Label>
              <NativeSelect
                id="media-filter-type"
                name="type"
                defaultValue={query.type}
                className={inputClass}
              >
                <option value="">Tất cả</option>
                <option value="IMAGE">IMAGE</option>
                <option value="AUDIO">AUDIO</option>
              </NativeSelect>
            </div>
            <div className="space-y-1.5 min-w-44">
              <Label
                htmlFor="media-filter-status"
                className="text-xs font-bold uppercase tracking-wider text-text-muted"
              >
                Trạng thái media
              </Label>
              <NativeSelect
                id="media-filter-status"
                name="status"
                defaultValue={query.status}
                className={inputClass}
              >
                <option value="">Tất cả</option>
                <option value="DRAFT">DRAFT</option>
                <option value="APPROVED">APPROVED</option>
                <option value="ARCHIVED">ARCHIVED</option>
              </NativeSelect>
            </div>
            <Button className={`${secondaryButton} gap-2`}>
              <Filter aria-hidden className="size-4" />
              <span>Lọc media</span>
            </Button>
          </div>

          {result.data && (
            <div className="flex items-center gap-2 self-center pt-2 sm:pt-0 text-xs font-medium text-text-muted">
              <Layers className="size-4 text-primary" aria-hidden />
              <span>Tổng số:</span>
              <Badge variant="outline" className="font-mono font-bold text-foreground">
                {result.data.meta.total} tệp
              </Badge>
            </div>
          )}
        </form>
      </Card>

      <ResourceState {...result} retry={result.retry} />

      {result.data && (
        <>
          {result.data.data.length === 0 && (
            <EmptyState>Chưa có media phù hợp.</EmptyState>
          )}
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

  const isImage = media.type === 'IMAGE';
  const Icon = isImage ? ImageIcon : Volume2;

  return (
    <Card asChild>
      <article className="min-w-0 space-y-5 rounded-2xl border border-border/80 bg-surface p-6 sm:p-7 shadow-xs hover:border-primary/30 transition-colors">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/40 pb-4">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Icon className="size-5" aria-hidden />
            </span>
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="break-all text-lg font-bold tracking-tight text-foreground sm:text-xl">
                  {media.type} · {media.id}
                </h2>
                <Badge variant="outline" className="text-[11px] font-mono text-text-muted">
                  {media.storageProvider ? 'R2 Storage' : 'HTTPS ngoài'}
                </Badge>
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
          <StatusBadge status={media.status} />
        </div>

        {media.rejectionReason && (
          <div className="rounded-xl border border-error/30 bg-error/10 p-3.5 text-xs font-medium text-error flex items-start gap-2">
            <CircleAlert className="size-4 shrink-0 mt-0.5" aria-hidden />
            <span>Lý do từ chối / thu hồi: {media.rejectionReason}</span>
          </div>
        )}

        {/* Bố cục 2 cột cân xứng: Cột trái (Xem trước & Kiểm duyệt), Cột phải (Biên tập Metadata) */}
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* Cột trái: Khung xem trước & Thao tác kiểm duyệt */}
          <div className="space-y-4 lg:col-span-5 flex flex-col justify-between h-full">
            <div className="space-y-3.5">
              {/* Khung Preview media */}
              <div className="rounded-xl border border-border/60 bg-muted/20 p-4 min-h-52 flex flex-col items-center justify-center text-center">
                {!url && !media.storageProvider ? (
                  <div className="space-y-2 p-3 text-text-muted">
                    <AlertTriangle className="size-8 mx-auto text-amber-600/80" aria-hidden />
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
                        {isImage ? 'Ảnh chưa tải bản xem trước' : 'Âm thanh chưa tải bản nghe thử'}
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
                  <div className="rounded-xl border border-border/60 bg-surface p-4 w-full">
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
                <p role="status" className="text-xs font-semibold text-error flex items-center gap-1.5 justify-center">
                  <CircleAlert className="size-3.5 shrink-0" aria-hidden />
                  <span>Không tải được media. Kiểm tra URL và quyền truy cập.</span>
                </p>
              )}

              <p className="text-[11px] text-text-muted text-center leading-relaxed">
                Xem trước sẽ kết nối tới máy chủ chứa media. Không xác minh giấy phép hoặc độ phù hợp bằng thao tác tải.
              </p>

              {/* Thông tin Provenance & Lưu trữ */}
              <div className="grid gap-1.5 text-xs text-text-muted font-mono rounded-xl border border-border/50 bg-muted/30 p-3.5">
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

            {/* Khối hành động duyệt/từ chối ngay dưới preview */}
            <div className="space-y-2.5 pt-2 border-t border-border/40">
              <p className="text-[11px] text-text-muted leading-relaxed">
                Xác nhận phê duyệt sau khi đã kiểm tra nội dung, bản quyền và giấy phép sử dụng.
              </p>
              <div className="flex flex-wrap gap-2.5">
                <ConfirmAction
                  label={`Duyệt media ${media.id}`}
                  disabled={busy || media.status !== 'DRAFT'}
                  description="Tôi đã kiểm tra nội dung, nguồn, ghi công, giấy phép và quyền sử dụng. Duyệt là xác nhận của con người; máy chủ kiểm tra metadata nhưng không tự xác minh bản quyền hoặc URL."
                  onConfirm={() =>
                    action(() =>
                      call((token) => adminApi.approveMedia(token, media.id)),
                    )
                  }
                />
                <ConfirmAction
                  label={`Từ chối / thu hồi ${media.id}`}
                  reason
                  disabled={busy}
                  description="Media chuyển sang ARCHIVED kèm lý do. Phải gỡ xuất bản các chủ đề đang dùng trước; máy chủ có thể từ chối khi còn phụ thuộc."
                  onConfirm={(reason) =>
                    action(() =>
                      call((token) => adminApi.rejectMedia(token, media.id, reason)),
                    )
                  }
                />
              </div>
            </div>
          </div>

          {/* Cột phải: Form biên tập Metadata */}
          <div className="space-y-3 lg:col-span-7">
            <EditorForm
              title={`Metadata ${media.id}`}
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
              APPROVED không thể sửa trực tiếp: cần từ chối/thu hồi trước, gỡ xuất
              bản các chủ đề phụ thuộc, sửa về DRAFT rồi duyệt lại. ARCHIVED kèm lý
              do là trạng thái từ chối của API.
            </p>
          </div>
        </div>
      </article>
    </Card>
  );
}
