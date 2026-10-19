'use client';

import { Card } from '@/components/ui/card';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';

import { useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import {
  Archive,
  CheckCircle2,
  CircleAlert,
  FileText,
  Link2Off,
  Save,
  Send,
  ShieldCheck,
  Undo2,
  XCircle,
} from 'lucide-react';
import { ApiClientError } from '@/lib/api-client';
import type { AdminInput } from '@/lib/admin-api';
import { CEFR_CODES } from '@/lib/types';
import {
  cardClass,
  inputClass,
  primaryButton,
  secondaryButton,
} from '@/components/ui';

export interface Field {
  name: string;
  label: string;
  required?: boolean;
  max?: number;
  kind?: 'text' | 'textarea' | 'order' | 'id' | 'url' | 'level' | 'type';
  nullable?: boolean;
}
export const topicFields: Field[] = [
  { name: 'title', label: 'Tên chủ đề', required: true, max: 160 },
  { name: 'slug', label: 'Slug', required: true, max: 120 },
  {
    name: 'description',
    label: 'Mô tả',
    kind: 'textarea',
    required: true,
    max: 500,
  },
  { name: 'cefrLevel', label: 'CEFR mục tiêu', kind: 'level', required: true },
  { name: 'displayOrder', label: 'Thứ tự hiển thị', kind: 'order' },
];
export const entryFields: Field[] = [
  { name: 'headword', label: 'Từ / cụm từ', required: true, max: 255 },
  { name: 'ipa', label: 'IPA', max: 120 },
];
export const senseFields: Field[] = [
  { name: 'meaningVi', label: 'Nghĩa tiếng Việt', required: true, max: 255 },
  { name: 'cefrLevel', label: 'CEFR của nghĩa', kind: 'level', required: true },
  {
    name: 'definitionEn',
    label: 'Định nghĩa tiếng Anh',
    max: 500,
    kind: 'textarea',
  },
  { name: 'partOfSpeech', label: 'Từ loại', max: 60 },
  {
    name: 'exampleSentence',
    label: 'Ví dụ tiếng Anh',
    max: 500,
    kind: 'textarea',
  },
  {
    name: 'exampleTranslationVi',
    label: 'Dịch ví dụ tiếng Việt',
    max: 500,
    kind: 'textarea',
  },
];
export const mediaFields: Field[] = [
  { name: 'publicUrl', label: 'URL HTTPS công khai', kind: 'url', max: 2048 },
  { name: 'storageKey', label: 'Storage key', max: 512 },
  { name: 'mimeType', label: 'MIME type', max: 120 },
  { name: 'altText', label: 'Mô tả ảnh (alt text)', max: 255 },
  { name: 'locale', label: 'Locale của audio', max: 20 },
  { name: 'accent', label: 'Giọng đọc', max: 60 },
  { name: 'source', label: 'Nguồn nội dung', max: 255 },
  {
    name: 'attribution',
    label: 'Thông tin ghi công',
    max: 500,
    kind: 'textarea',
  },
  { name: 'license', label: 'Giấy phép / quyền sử dụng', max: 120 },
];

export function safeMediaUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (
      url.protocol !== 'https:' ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      return null;
    return url.href;
  } catch {
    return null;
  }
}

export function StatusBadge({ status }: { status: string }) {
  const Icon =
    status === 'DRAFT'
      ? FileText
      : status === 'ARCHIVED'
        ? Archive
        : CheckCircle2;
  const label: Record<string, string> = {
    DRAFT: 'DRAFT · Bản nháp / chờ duyệt',
    PUBLISHED: 'PUBLISHED · Đã xuất bản',
    APPROVED: 'APPROVED · Đã duyệt',
    ARCHIVED: 'ARCHIVED · Lưu trữ / từ chối',
  };
  return (
    <Badge
      variant="secondary"
      className="h-auto whitespace-normal px-3 py-2 text-sm"
    >
      <Icon aria-hidden />
      {label[status] ?? status}
    </Badge>
  );
}

export function AdminError({ error }: { error: unknown }) {
  if (!error) return null;
  const known = error instanceof ApiClientError;
  const status = known ? error.status : 0;
  const message =
    status === 403
      ? '403 — Không có quyền thực hiện. Quyền được kiểm tra tại máy chủ.'
      : status === 404
        ? '404 — Nội dung không tồn tại hoặc đã thay đổi.'
        : status === 503
          ? 'API hoặc xác thực chưa khả dụng. Không có thay đổi nào được xác nhận.'
          : status === 409
            ? 'Xung đột nội dung. Có thể cần gỡ xuất bản các chủ đề liên quan trước khi sửa. Hãy tải lại để đối chiếu.'
            : status === 401
              ? 'Phiên đăng nhập không còn hợp lệ.'
              : status === 0
                ? 'Không thể kết nối. Kết quả thao tác chưa được xác nhận; tải lại trước khi thử lại.'
                : 'Không thể hoàn tất yêu cầu. Kiểm tra các trường và trạng thái nội dung.';
  return (
    <Alert
      variant="destructive"
      className="space-y-2 rounded-control border border-error bg-surface p-4 text-error"
    >
      <CircleAlert aria-hidden />
      <p>{message}</p>
      {known && <p className="text-sm">Mã lỗi: {error.code}</p>}
      {known &&
        [400, 409, 422].includes(status) &&
        error.details.length > 0 && (
          <ul className="list-inside list-disc break-words">
            {error.details.map((item, i) => (
              <li key={i}>
                <strong>{item.field}</strong>:{' '}
                {item.messages.join(' ') || item.codes.join(', ')}
                {item.messages.length > 0 && item.codes.length > 0 && (
                  <span className="text-sm"> ({item.codes.join(', ')})</span>
                )}
              </li>
            ))}
          </ul>
        )}
      {known &&
        error.requestId &&
        /^[A-Za-z0-9._:-]{1,100}$/.test(error.requestId) && (
          <p className="break-all text-sm">Mã hỗ trợ: {error.requestId}</p>
        )}
    </Alert>
  );
}

export function ConfirmAction({
  label,
  description,
  onConfirm,
  disabled = false,
  reason = false,
}: {
  label: string;
  description: string;
  onConfirm: (reason: string) => Promise<void>;
  disabled?: boolean;
  reason?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const Icon = label.startsWith('Xuất bản')
    ? Send
    : label.startsWith('Gỡ xuất bản')
      ? Undo2
      : label.startsWith('Lưu trữ')
        ? Archive
        : label.startsWith('Bỏ liên kết')
          ? Link2Off
          : reason
            ? XCircle
            : ShieldCheck;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button
          className={secondaryButton}
          disabled={disabled || busy}
          onClick={() => {
            setError(null);
          }}
        >
          <Icon aria-hidden />
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => {
          if (busy) event.preventDefault();
        }}
      >
        <DialogTitle className="text-xl font-semibold">{label}</DialogTitle>
        <DialogDescription className="leading-relaxed">
          {description}
        </DialogDescription>
        <AdminError error={error} />
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy) return;
            const value = new FormData(event.currentTarget).get('reason');
            setBusy(true);
            setError(null);
            try {
              await onConfirm(typeof value === 'string' ? value.trim() : '');
              setOpen(false);
            } catch (e) {
              setError(e);
            } finally {
              setBusy(false);
            }
          }}
        >
          {reason && (
            <Label className="my-4 block space-y-2">
              Lý do từ chối / thu hồi
              <Textarea
                name="reason"
                required
                maxLength={500}
                className={inputClass}
                disabled={busy}
              />
            </Label>
          )}
          <div className="mt-5 flex flex-wrap gap-3">
            <Button
              type="button"
              className={secondaryButton}
              disabled={busy}
              onClick={() => setOpen(false)}
            >
              Hủy
            </Button>
            <Button className={primaryButton} disabled={busy}>
              {busy ? 'Đang xác nhận…' : 'Xác nhận'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EditorForm({
  title,
  fields,
  initial = {},
  onSave,
  disabled = false,
  submitLabel = 'Lưu bản nháp',
}: {
  title: string;
  fields: Field[];
  initial?: Record<string, unknown>;
  onSave: (input: AdminInput) => Promise<void>;
  disabled?: boolean;
  submitLabel?: string;
}) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      fields.map((field) => [
        field.name,
        initial[field.name] === null || initial[field.name] === undefined
          ? ''
          : String(initial[field.name]),
      ]),
    ),
  );
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [leaveHref, setLeaveHref] = useState<string | null>(null);
  const leaveTrigger = useRef<HTMLElement | null>(null);
  const router = useRouter();
  const prefix = useId();
  useEffect(() => {
    if (!dirty) return;
    const before = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    const click = (event: MouseEvent) => {
      const link =
        event.target instanceof Element
          ? event.target.closest('a[href]')
          : null;
      if (link instanceof HTMLAnchorElement) {
        event.preventDefault();
        event.stopImmediatePropagation();
        leaveTrigger.current = link;
        setLeaveHref(link.href);
      }
    };
    window.addEventListener('beforeunload', before);
    document.addEventListener('click', click, true);
    return () => {
      window.removeEventListener('beforeunload', before);
      document.removeEventListener('click', click, true);
    };
  }, [dirty]);
  return (
    <>
      <Card asChild>
        <form
          noValidate
          className={`${cardClass} space-y-5`}
          aria-label={title}
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy || disabled) return;
            const input: AdminInput = {};
            const issues: {
              field: string;
              codes: string[];
              messages: string[];
            }[] = [];
            for (const field of fields) {
              const value = values[field.name]?.trim() ?? '';
              let message = '';
              if (field.required && !value) message = 'Trường này là bắt buộc.';
              else if (field.max && value.length > field.max)
                message = `Tối đa ${field.max} ký tự.`;
              else if (
                value &&
                field.name === 'slug' &&
                !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value.toLowerCase())
              )
                message = 'Slug dùng chữ thường, số và dấu gạch nối đơn.';
              else if (
                value &&
                field.kind === 'id' &&
                !/^[A-Za-z0-9_-]{1,30}$/.test(value)
              )
                message = 'ID không hợp lệ (tối đa 30 ký tự).';
              else if (value && field.kind === 'url' && !safeMediaUrl(value))
                message =
                  'Dùng HTTPS không có thông tin đăng nhập, query hoặc fragment.';
              else if (
                !value &&
                field.kind === 'url' &&
                typeof initial[field.name] === 'string' &&
                initial[field.name]
              )
                message =
                  'API yêu cầu URL HTTPS hợp lệ khi thay đổi URL đã có.';
              else if (
                field.kind === 'order' &&
                value &&
                (!/^\d+$/.test(value) || Number(value) > 100000)
              )
                message = 'Nhập số nguyên từ 0 đến 100000.';
              if (message)
                issues.push({
                  field: field.name,
                  codes: ['invalid'],
                  messages: [message],
                });
              else if (field.nullable) input[field.name] = value || null;
              else if (field.kind === 'order') {
                if (value) input[field.name] = Number(value);
              } else if (
                value ||
                (typeof initial[field.name] === 'string' && initial[field.name])
              )
                input[field.name] = value;
            }
            if (issues.length) {
              setError(
                new ApiClientError(
                  400,
                  'VALIDATION_ERROR',
                  'Invalid fields',
                  issues,
                ),
              );
              return;
            }
            setBusy(true);
            setError(null);
            setSaved(false);
            try {
              await onSave(input);
              setDirty(false);
              setSaved(true);
            } catch (e) {
              setError(e);
            } finally {
              setBusy(false);
            }
          }}
        >
          <h2 className="text-xl font-semibold">{title}</h2>
          <div className="grid min-w-0 gap-4 sm:grid-cols-2">
            {fields.map((field) => {
              const errorDetails =
                error instanceof ApiClientError
                  ? error.details.filter((item) => item.field === field.name)
                  : [];
              const props = {
                id: `${prefix}-${field.name}`,
                name: field.name,
                value: values[field.name] ?? '',
                disabled: disabled || busy,
                required: field.required,
                'aria-invalid': errorDetails.length
                  ? (true as const)
                  : undefined,
                'aria-describedby': errorDetails.length
                  ? `${prefix}-${field.name}-error`
                  : undefined,
                className: inputClass,
                onChange: (
                  event: React.ChangeEvent<
                    HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
                  >,
                ) => {
                  setValues({ ...values, [field.name]: event.target.value });
                  setDirty(true);
                  setSaved(false);
                },
              };
              return (
                <div key={field.name} className="min-w-0 space-y-2">
                  <Label className="block font-medium" htmlFor={props.id}>
                    {field.label}
                    {field.required ? ' *' : ''}
                  </Label>
                  {field.kind === 'level' || field.kind === 'type' ? (
                    <NativeSelect {...props}>
                      <option value="">Chọn…</option>
                      {(field.kind === 'level'
                        ? CEFR_CODES
                        : ['IMAGE', 'AUDIO']
                      ).map((value) => (
                        <option key={value}>{value}</option>
                      ))}
                    </NativeSelect>
                  ) : field.kind === 'textarea' ? (
                    <Textarea {...props} maxLength={field.max} rows={3} />
                  ) : (
                    <Input
                      {...props}
                      type={field.kind === 'order' ? 'number' : 'text'}
                      min={field.kind === 'order' ? 0 : undefined}
                      max={field.kind === 'order' ? 100000 : undefined}
                      maxLength={field.max}
                    />
                  )}
                  {errorDetails.length > 0 && (
                    <p id={`${props.id}-error`} className="text-sm text-error">
                      {errorDetails.flatMap((item) => item.messages).join(' ')}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
          <AdminError error={error} />
          {saved && (
            <p role="status" className="text-success">
              Máy chủ đã xác nhận lưu.
            </p>
          )}
          <Button className={primaryButton} disabled={disabled || busy}>
            <Save aria-hidden />
            {busy ? 'Đang lưu…' : submitLabel}
          </Button>
          {dirty && (
            <span className="ml-3 text-sm text-text-muted">
              Có thay đổi chưa lưu
            </span>
          )}
        </form>
      </Card>
      <Dialog
        open={leaveHref !== null}
        onOpenChange={(open) => {
          if (!open) setLeaveHref(null);
        }}
      >
        <DialogContent
          showCloseButton={false}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            leaveTrigger.current?.focus();
          }}
        >
          <DialogTitle>Có thay đổi chưa lưu</DialogTitle>
          <DialogDescription>
            Rời trang sẽ bỏ các thay đổi chưa lưu. Bạn muốn tiếp tục biên tập
            hay rời trang?
          </DialogDescription>
          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setLeaveHref(null)}
            >
              Tiếp tục biên tập
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (!leaveHref) return;
                const next = new URL(leaveHref);
                setDirty(false);
                setLeaveHref(null);
                if (next.origin === window.location.origin)
                  router.push(next.pathname + next.search + next.hash);
                else window.location.assign(next.href);
              }}
            >
              Rời trang và bỏ thay đổi
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
