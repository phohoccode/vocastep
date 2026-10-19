'use client';

import { Card } from '@/components/ui/card';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';

import { useCallback, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Filter, FolderPlus, ImagePlay, Pencil } from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import {
  cardClass,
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
  if (path.length === 0) return <Topics />;
  if (path.length === 2 && path[0] === 'topics')
    return <TopicEditor id={path[1]} />;
  if (path.length === 1 && path[0] === 'entries') return <Entries />;
  if (path.length === 2 && path[0] === 'entries')
    return <EntryEditor id={path[1]} />;
  if (path.length === 1 && path[0] === 'media') return <MediaStudio />;
  return (
    <>
      <h1 className="text-2xl font-bold">404 — Không tìm thấy trang</h1>
      <Link className={secondaryButton} href="/admin/content">
        Trở về Content Studio
      </Link>
    </>
  );
}

function Topics() {
  const call = useAdmin();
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
      <PageHeading step="Content Studio" title="Chủ đề từ vựng">
        <p>
          Biên tập nội dung thật; duyệt media và xuất bản là các thao tác riêng
          biệt.
        </p>
      </PageHeading>
      <Link className={primaryButton} href="/admin/content/topics/new">
        <FolderPlus aria-hidden />
        Tạo chủ đề
      </Link>
      <form
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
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
        <Label>
          Tìm tên / mô tả
          <Input name="search" maxLength={100} className={inputClass} />
        </Label>
        <Label>
          CEFR
          <NativeSelect name="level" className={inputClass}>
            <option value="">Tất cả</option>
            {CEFR_CODES.map((level) => (
              <option key={level}>{level}</option>
            ))}
          </NativeSelect>
        </Label>
        <Label>
          Trạng thái
          <NativeSelect name="status" className={inputClass}>
            <option value="">Tất cả</option>
            {['DRAFT', 'PUBLISHED', 'ARCHIVED'].map((status) => (
              <option key={status}>{status}</option>
            ))}
          </NativeSelect>
        </Label>
        <Button className={`${secondaryButton} self-end`}>
          <Filter aria-hidden />
          Lọc chủ đề
        </Button>
      </form>
      <ResourceState {...result} retry={result.retry} />
      {result.data && (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {result.data.data.length === 0 ? (
              <EmptyState>Chưa có chủ đề phù hợp.</EmptyState>
            ) : (
              result.data.data.map((topic) => (
                <Card asChild key={topic.id}>
                  <article className={`${cardClass} min-w-0 space-y-3`}>
                    <h2 className="break-words text-xl font-semibold">
                      {topic.title}
                    </h2>
                    <StatusBadge status={topic.status} />
                    <p>
                      {topic.cefrLevel} · {topic.vocabularyCount ?? '—'} nghĩa
                      được liên kết
                    </p>
                    <p className="break-all text-sm text-text-muted">
                      {topic.slug}
                    </p>
                    <Link
                      className={secondaryButton}
                      href={`/admin/content/topics/${encodeURIComponent(topic.id)}`}
                    >
                      <Pencil aria-hidden />
                      Biên tập chủ đề
                    </Link>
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
      <p className="text-sm text-text-muted">
        API lưu audit cho các thao tác, nhưng chưa có endpoint đọc lịch sử
        audit. Danh sách không cung cấp chỉ số sẵn sàng media.
      </p>
    </div>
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
      <Link className={secondaryButton} href="/admin/content">
        Về danh sách chủ đề
      </Link>
      <PageHeading
        step="Content Studio / Chủ đề"
        title={id === 'new' ? 'Tạo chủ đề' : 'Biên tập chủ đề'}
      />
      {id !== 'new' && <ResourceState {...result} retry={result.retry} />}
      {feedback && (
        <p role="status" className="text-success">
          {feedback}
        </p>
      )}
      <AdminError error={error} />
      {(id === 'new' || topic) && (
        <>
          {topic && (
            <div className="space-y-3">
              <StatusBadge status={topic.status} />
              <p className="break-all text-sm">ID: {topic.id}</p>
              <p>
                Gỡ xuất bản trước khi sửa chủ đề, liên kết hoặc thứ tự. Nội dung
                đã lưu trữ không thể sửa qua API hiện tại.
              </p>
              <div className="flex flex-wrap gap-3">
                <ConfirmAction
                  label="Xuất bản chủ đề"
                  disabled={busy || topic.status !== 'DRAFT'}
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
            </div>
          )}
          <EditorForm
            key={topic ? `${id}-${topic.updatedAt}` : 'new'}
            title="Thông tin chủ đề"
            fields={
              topic
                ? [
                    ...topicFields,
                    {
                      name: 'coverMediaId',
                      label: 'ID media ảnh bìa (trống để bỏ liên kết)',
                      kind: 'id',
                      nullable: true,
                    },
                  ]
                : topicFields
            }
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
  const disabled = busy || topic.status !== 'DRAFT';
  return (
    <section className="space-y-5">
      <h2 className="text-2xl font-semibold">Nghĩa trong chủ đề</h2>
      <p>
        Mỗi liên kết trỏ tới một nghĩa cụ thể, không phải toàn bộ từ. Thứ tự
        phải duy nhất (0–100000); đổi chỗ bằng một vị trí tạm chưa dùng rồi lưu
        từng bước. Máy chủ kiểm tra CEFR và xung đột.
      </p>
      <Link href="/admin/content/entries" className={secondaryButton}>
        Tìm / tạo từ và lấy ID nghĩa
      </Link>
      <EditorForm
        title="Liên kết nghĩa có sẵn"
        fields={[
          {
            name: 'vocabularySenseId',
            label: 'ID nghĩa cần liên kết',
            required: true,
            kind: 'id',
          },
          {
            name: 'displayOrder',
            label: 'Thứ tự mới',
            required: true,
            kind: 'order',
          },
          { name: 'note', label: 'Ghi chú liên kết', max: 255 },
        ]}
        disabled={disabled}
        onSave={(input) =>
          action(() => call((token) => adminApi.attach(token, topic.id, input)))
        }
      />
      {topic.vocabulary?.length === 0 && (
        <p>
          Chưa có nghĩa được liên kết. Máy chủ sẽ từ chối xuất bản khi chưa đủ
          điều kiện.
        </p>
      )}
      {topic.vocabulary?.map((link) => (
        <article key={link.vocabularySenseId} className="space-y-3">
          <p className="break-words font-semibold">
            {link.vocabularySense?.entry?.headword ?? 'Nghĩa'} —{' '}
            {link.vocabularySense?.meaningVi} ·{' '}
            {link.vocabularySense?.cefrLevel}
          </p>
          <p className="break-all text-sm">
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
              },
              { name: 'note', label: 'Ghi chú', max: 255 },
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
        </article>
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
      <form
        className="flex flex-wrap items-end gap-4"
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
        <Label>
          Tìm từ
          <Input className={inputClass} name="search" maxLength={100} />
        </Label>
        <Label>
          Trạng thái từ
          <NativeSelect className={inputClass} name="status">
            <option value="">Tất cả</option>
            {['DRAFT', 'PUBLISHED', 'ARCHIVED'].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </NativeSelect>
        </Label>
        <Button className={secondaryButton}>
          <Filter aria-hidden />
          Lọc từ
        </Button>
      </form>
      <ResourceState {...result} retry={result.retry} />
      {result.data && (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {result.data.data.length === 0 ? (
              <EmptyState>Chưa có từ phù hợp.</EmptyState>
            ) : (
              result.data.data.map((entry) => (
                <Card asChild key={entry.id}>
                  <article className={`${cardClass} min-w-0 space-y-3`}>
                    <h2 className="break-words text-xl font-semibold">
                      {entry.headword}
                    </h2>
                    <StatusBadge status={entry.status} />
                    <ul>
                      {entry.senses?.map((sense) => (
                        <li className="break-words" key={sense.id}>
                          {sense.meaningVi} · {sense.cefrLevel} · ID: {sense.id}
                        </li>
                      ))}
                    </ul>
                    <Link
                      className={secondaryButton}
                      href={`/admin/content/entries/${encodeURIComponent(entry.id)}`}
                    >
                      Biên tập từ & nghĩa
                    </Link>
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
      <Link className={secondaryButton} href="/admin/content/entries">
        Về danh sách từ
      </Link>
      <PageHeading
        step="Content Studio / Từ & nghĩa"
        title="Biên tập từ & nghĩa"
      />
      <ResourceState {...result} retry={result.retry} />
      <AdminError error={error} />
      <p>
        Gỡ xuất bản tất cả chủ đề đang dùng nội dung trước khi sửa hoặc lưu trữ.
        Máy chủ sẽ trả danh sách phụ thuộc khi bị chặn. Chỉnh sửa đưa từ/nghĩa
        về DRAFT; không tự xuất bản.
      </p>
      {result.data && (
        <EntryForms
          key={`${id}-${result.data.updatedAt}-${result.data.senses?.map((s) => `${s.id}:${s.updatedAt}`).join(',')}`}
          entry={result.data}
          busy={busy}
          action={action}
        />
      )}
    </div>
  );
}

function EntryForms({
  entry,
  busy,
  action,
}: {
  entry: AdminEntry;
  busy: boolean;
  action: (operation: () => Promise<unknown>) => Promise<void>;
}) {
  const call = useAdmin();
  return (
    <>
      <StatusBadge status={entry.status} />
      <p className="break-all text-sm">ID từ: {entry.id}</p>
      <EditorForm
        title="Thông tin từ"
        fields={[
          ...entryFields,
          {
            name: 'pronunciationAudioId',
            label: 'ID audio phát âm (trống để bỏ liên kết)',
            kind: 'id',
            nullable: true,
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
      <ConfirmAction
        label="Lưu trữ từ"
        description="Lưu trữ từ và giữ nghĩa/lịch sử. Chủ đề phụ thuộc phải được gỡ xuất bản trước."
        disabled={busy || entry.status === 'ARCHIVED'}
        onConfirm={() =>
          action(() => call((token) => adminApi.archiveEntry(token, entry.id)))
        }
      />
      <EditorForm
        title="Thêm nghĩa mới"
        fields={senseFields}
        disabled={busy || entry.status === 'ARCHIVED'}
        onSave={(input) =>
          action(() =>
            call((token) => adminApi.createSense(token, entry.id, input)),
          )
        }
      />
      {!entry.senses?.length && (
        <p>Chưa có nghĩa. Mỗi nghĩa sẽ có CEFR và ảnh riêng.</p>
      )}
      {entry.senses?.map((sense) => (
        <SenseForm
          key={`${sense.id}-${sense.updatedAt}`}
          sense={sense}
          busy={busy}
          action={action}
        />
      ))}
    </>
  );
}

function SenseForm({
  sense,
  busy,
  action,
}: {
  sense: AdminSense;
  busy: boolean;
  action: (operation: () => Promise<unknown>) => Promise<void>;
}) {
  const call = useAdmin();
  return (
    <section className="space-y-3">
      <StatusBadge status={sense.status} />
      <p className="break-all text-sm">ID nghĩa để liên kết: {sense.id}</p>
      <EditorForm
        title={`Nghĩa: ${sense.meaningVi}`}
        fields={[
          ...senseFields,
          {
            name: 'imageMediaId',
            label: 'ID ảnh (trống để bỏ liên kết)',
            kind: 'id',
            nullable: true,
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
      <ConfirmAction
        label={`Lưu trữ nghĩa ${sense.meaningVi}`}
        description="Giữ lại nghĩa và lịch sử, nhưng ngừng sử dụng trong nội dung xuất bản. Máy chủ kiểm tra các chủ đề phụ thuộc."
        disabled={busy || sense.status === 'ARCHIVED'}
        onConfirm={() =>
          action(() => call((token) => adminApi.archiveSense(token, sense.id)))
        }
      />
    </section>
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
      <p>
        Tải được media không chứng minh quyền sử dụng. Người quản trị phải kiểm
        tra nội dung, nguồn, ghi công và giấy phép, rồi duyệt riêng. Lưu
        metadata không đồng nghĩa với duyệt.
      </p>
      <MediaUpload
        onUploaded={() => {
          result.retry();
          setRevision((value) => value + 1);
        }}
      />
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
      <form
        className="flex flex-wrap items-end gap-4"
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
        <Label>
          Loại
          <NativeSelect name="type" className={inputClass}>
            <option value="">Tất cả</option>
            <option>IMAGE</option>
            <option>AUDIO</option>
          </NativeSelect>
        </Label>
        <Label>
          Trạng thái media
          <NativeSelect name="status" className={inputClass}>
            <option value="">Tất cả</option>
            <option>DRAFT</option>
            <option>APPROVED</option>
            <option>ARCHIVED</option>
          </NativeSelect>
        </Label>
        <Button className={secondaryButton}>
          <Filter aria-hidden />
          Lọc media
        </Button>
      </form>
      <ResourceState {...result} retry={result.retry} />
      {result.data && (
        <>
          {result.data.data.length === 0 && (
            <EmptyState>Chưa có media phù hợp.</EmptyState>
          )}
          {result.data.data.map((media) => (
            <MediaCard
              key={`${media.id}-${media.updatedAt}`}
              media={media}
              busy={busy}
              action={action}
            />
          ))}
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
  return (
    <Card asChild>
      <article className="min-w-0 space-y-4 rounded-panel border border-border p-4 sm:p-6">
        <h2 className="break-all text-xl font-semibold">
          {media.type} · {media.id}
        </h2>
        <StatusBadge status={media.status} />
        <p>
          Người duyệt: {media.reviewedById ?? 'Chưa duyệt'} · Thời điểm (giờ địa
          phương):{' '}
          {media.reviewedAt ? (
            <time dateTime={media.reviewedAt}>
              {new Date(media.reviewedAt).toLocaleString('vi-VN')}
            </time>
          ) : (
            '—'
          )}
        </p>
        {media.rejectionReason && (
          <p className="break-words">
            Lý do từ chối / thu hồi: {media.rejectionReason}
          </p>
        )}
        <p className="break-all text-sm">
          URL: {media.publicUrl ?? 'Chưa có'} · Storage key:{' '}
          {media.storageKey ?? 'Chưa có'}
        </p>
        <p className="break-words">
          Nguồn: {media.source ?? 'Chưa có'} · Ghi công:{' '}
          {media.attribution ?? 'Chưa có'} · Giấy phép:{' '}
          {media.license ?? 'Chưa có'}
        </p>
        <p className="text-sm text-text-muted">
          Xem trước sẽ kết nối tới máy chủ chứa media. Không xác minh giấy phép
          hoặc độ phù hợp bằng thao tác tải.
        </p>
        <AdminError error={previewError} />
        {failed && (
          <p role="status">
            Không tải được media. Kiểm tra URL và quyền truy cập.
          </p>
        )}
        {!url && !media.storageProvider ? (
          <p>Không thể xem trước: thiếu URL HTTPS an toàn.</p>
        ) : !preview || failed ? (
          <Button
            className={secondaryButton}
            disabled={previewBusy}
            onClick={() => void loadPreview()}
          >
            <ImagePlay aria-hidden />
            {failed
              ? 'Thử lại bản xem trước'
              : media.storageProvider
                ? 'Tải bản xem trước riêng tư'
                : 'Tải bản xem trước'}
          </Button>
        ) : media.type === 'IMAGE' ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={privateUrl ?? url ?? undefined}
              alt={media.altText || 'Media đang chờ biên tập mô tả'}
              referrerPolicy="no-referrer"
              className="max-h-64 max-w-full rounded-control object-contain"
              onError={() => setFailed(true)}
            />
          </>
        ) : (
          <audio
            controls
            preload="metadata"
            aria-label={`Nghe thử media ${media.id}`}
            src={privateUrl ?? url ?? undefined}
            onError={() => setFailed(true)}
            className="w-full max-w-md"
          />
        )}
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
        <p className="text-sm">
          APPROVED không thể sửa trực tiếp: cần từ chối/thu hồi trước, gỡ xuất
          bản các chủ đề phụ thuộc, sửa về DRAFT rồi duyệt lại. ARCHIVED kèm lý
          do là trạng thái từ chối của API.
        </p>
        <div className="flex flex-wrap gap-3">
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
      </article>
    </Card>
  );
}
