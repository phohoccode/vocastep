'use client';
import { browserMediaUrl } from '@/lib/media-url';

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
  AlertTriangle,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import { ApiClientError } from '@/lib/api-client';
import type { AdminInput } from '@/lib/admin-api';
import type { AdminTopic, AdminEntry, AdminMedia } from '@/lib/admin-types';
import { CEFR_CODES } from '@/lib/types';
import { inputClass, primaryButton, secondaryButton } from '@/components/ui';
import { translateAdminError, generateSlug } from './admin-errors';
import { AdminMediaField } from './admin-media-field';
import type { MediaPickerContext } from './admin-media-picker-modal';

export interface Field {
  name: string;
  label: string;
  required?: boolean;
  max?: number;
  kind?: 'text' | 'textarea' | 'order' | 'id' | 'url' | 'level' | 'type' | 'media';
  mediaType?: 'IMAGE' | 'AUDIO';
  mediaTitle?: string;
  mediaPickerTitle?: string;
  mediaDescription?: string;
  mediaContextHint?: string;
  mediaContext?: MediaPickerContext;
  nullable?: boolean;
  helperText?: string;
  placeholder?: string;
  colSpan?: 'full' | 'half' | 'third' | 'quarter';
}

export const topicFields: Field[] = [
  {
    name: 'title',
    label: 'Tên chủ đề',
    required: true,
    max: 160,
    placeholder: 'VD: Gia đình & Mái ấm, Everyday Objects...',
    helperText: 'Tên chủ đề ngắn gọn, rõ ràng, thân thiện với học viên.',
    colSpan: 'half',
  },
  {
    name: 'slug',
    label: 'Slug',
    required: true,
    max: 120,
    placeholder: 'VD: gia-dinh-mai-am, everyday-objects',
    helperText:
      'Định danh URL (chữ thường không dấu, số, gạch nối). Tự động tạo từ tên.',
    colSpan: 'half',
  },
  {
    name: 'cefrLevel',
    label: 'CEFR mục tiêu',
    kind: 'level',
    required: true,
    helperText:
      'Cấp độ CEFR của chủ đề. Mọi nghĩa liên kết phải cùng cấp độ này.',
    colSpan: 'half',
  },
  {
    name: 'displayOrder',
    label: 'Thứ tự hiển thị',
    kind: 'order',
    placeholder: 'VD: 1, 2, 3...',
    helperText: 'Số nguyên (0–100000) xác định vị trí sắp xếp trong danh mục.',
    colSpan: 'half',
  },
  {
    name: 'description',
    label: 'Mô tả',
    kind: 'textarea',
    required: true,
    max: 500,
    placeholder: 'Mô tả nội dung và mục tiêu từ vựng của chủ đề...',
    helperText:
      'Mô tả hiển thị cho học viên trước khi bắt đầu bài học (tối đa 500 ký tự).',
    colSpan: 'full',
  },
];

export const entryFields: Field[] = [
  {
    name: 'headword',
    label: 'Từ / cụm từ',
    required: true,
    max: 255,
    placeholder: 'VD: apple, get along with, library...',
    helperText: 'Từ hoặc cụm từ tiếng Anh nguyên thể.',
    colSpan: 'half',
  },
  {
    name: 'ipa',
    label: 'IPA',
    max: 120,
    placeholder: 'VD: /ˈæp.əl/',
    helperText: 'Ký âm phiên âm quốc tế chuẩn (tùy chọn).',
    colSpan: 'half',
  },
];

export const senseFields: Field[] = [
  {
    name: 'meaningVi',
    label: 'Nghĩa tiếng Việt',
    required: true,
    max: 255,
    placeholder: 'VD: quả táo, thư viện...',
    helperText: 'Giải nghĩa tiếng Việt ngắn gọn, đúng ngữ cảnh.',
    colSpan: 'third',
  },
  {
    name: 'cefrLevel',
    label: 'CEFR của nghĩa',
    kind: 'level',
    required: true,
    helperText: 'Cấp độ khó của nghĩa từ vựng này theo thang đo CEFR.',
    colSpan: 'third',
  },
  {
    name: 'partOfSpeech',
    label: 'Từ loại',
    max: 60,
    placeholder: 'noun, verb, adjective...',
    helperText: 'Từ loại tương ứng với nghĩa này.',
    colSpan: 'third',
  },
  {
    name: 'definitionEn',
    label: 'Định nghĩa tiếng Anh',
    max: 500,
    kind: 'textarea',
    placeholder:
      'A round fruit with firm, white flesh and a green, red, or yellow skin...',
    helperText: 'Định nghĩa ngắn gọn bằng tiếng Anh (tùy chọn).',
    colSpan: 'third',
  },
  {
    name: 'exampleSentence',
    label: 'Ví dụ tiếng Anh',
    max: 500,
    kind: 'textarea',
    placeholder: 'She ate a ripe red apple for breakfast.',
    helperText: 'Câu ví dụ tiếng Anh minh họa ngữ cảnh sử dụng.',
    colSpan: 'third',
  },
  {
    name: 'exampleTranslationVi',
    label: 'Dịch ví dụ tiếng Việt',
    max: 500,
    kind: 'textarea',
    placeholder: 'Cô ấy ăn một quả táo đỏ chín vào bữa sáng.',
    helperText: 'Bản dịch tiếng Việt của câu ví dụ.',
    colSpan: 'third',
  },
];

export const mediaFields: Field[] = [
  {
    name: 'publicUrl',
    label: 'URL HTTPS công khai',
    kind: 'url',
    max: 2048,
    placeholder: 'https://...',
    helperText:
      'Đường dẫn HTTPS an toàn tới tệp media (không chứa query hay token).',
    colSpan: 'full',
  },
  {
    name: 'storageKey',
    label: 'Storage key',
    max: 512,
    placeholder: 'vocastep-media/...',
    helperText: 'Khóa định danh nội bộ trong bucket S3 riêng tư.',
    colSpan: 'half',
  },
  {
    name: 'mimeType',
    label: 'MIME type',
    max: 120,
    placeholder: 'image/jpeg, audio/mpeg...',
    helperText: 'Kiểu MIME của tệp (ví dụ: image/png hoặc audio/mpeg).',
    colSpan: 'half',
  },
  {
    name: 'altText',
    label: 'Mô tả ảnh (alt text)',
    max: 255,
    placeholder: 'Mô tả nội dung hình ảnh...',
    helperText:
      'Bắt buộc với ảnh: mô tả nội dung trực quan cho trợ năng học tập.',
    colSpan: 'full',
  },
  {
    name: 'locale',
    label: 'Locale của audio',
    max: 20,
    placeholder: 'en-US, en-GB...',
    helperText: 'Mã ngôn ngữ và vùng phát âm (ví dụ: en-US, en-GB).',
    colSpan: 'half',
  },
  {
    name: 'accent',
    label: 'Giọng đọc',
    max: 60,
    placeholder: 'American, British...',
    helperText: 'Mô tả đặc trưng ngữ điệu / giọng đọc.',
    colSpan: 'half',
  },
  {
    name: 'source',
    label: 'Nguồn nội dung',
    max: 255,
    placeholder: 'Unsplash, Tự sản xuất...',
    helperText: 'Nguồn cung cấp hình ảnh hoặc âm thanh.',
    colSpan: 'half',
  },
  {
    name: 'license',
    label: 'Giấy phép sử dụng',
    max: 120,
    placeholder: 'CC0, CC-BY 4.0, Editorial License...',
    helperText: 'Căn cứ pháp lý cho phép sử dụng trong nền tảng học tập.',
    colSpan: 'half',
  },
  {
    name: 'attribution',
    label: 'Thông tin ghi công',
    max: 500,
    kind: 'textarea',
    placeholder: 'Photo by John Doe on Unsplash...',
    helperText: 'Ghi nhận quyền tác giả theo điều khoản giấy phép.',
    colSpan: 'full',
  },
];

export function safeMediaUrl(value: string | null | undefined): string | null {
  return browserMediaUrl(value);
}

export function StatusBadge({
  status,
  compact = false,
}: {
  status: string;
  compact?: boolean;
}) {
  const Icon =
    status === 'DRAFT'
      ? FileText
      : status === 'ARCHIVED'
        ? Archive
        : CheckCircle2;
  const label: Record<string, string> = compact
    ? {
        DRAFT: 'Bản nháp',
        PUBLISHED: 'Đã xuất bản',
        APPROVED: 'Đã duyệt',
        ARCHIVED: 'Lưu trữ',
      }
    : {
        DRAFT: 'DRAFT · Bản nháp / chờ duyệt',
        PUBLISHED: 'PUBLISHED · Đã xuất bản',
        APPROVED: 'APPROVED · Đã duyệt',
        ARCHIVED: 'ARCHIVED · Lưu trữ / từ chối',
      };

  const statusStyles: Record<string, string> = {
    DRAFT: 'bg-amber-500/10 text-amber-700 border-amber-300/60',
    PUBLISHED: 'bg-emerald-500/10 text-emerald-700 border-emerald-300/60',
    APPROVED: 'bg-blue-500/10 text-blue-700 border-blue-300/60',
    ARCHIVED: 'bg-slate-500/10 text-slate-700 border-slate-300/60',
  };

  return (
    <Badge
      variant="secondary"
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border ${
        compact
          ? 'h-6 px-2 text-[11px] font-semibold'
          : 'h-auto whitespace-normal px-3 py-1.5 text-xs font-bold'
      } ${statusStyles[status] ?? 'bg-muted text-text-muted border-border'}`}
    >
      <Icon
        aria-hidden
        className={compact ? 'size-3 shrink-0' : 'size-3.5 shrink-0'}
      />
      <span>{label[status] ?? status}</span>
    </Badge>
  );
}

export function AdminError({
  error,
  context,
}: {
  error: unknown;
  context?: { topic?: AdminTopic | null; entry?: AdminEntry | null };
}) {
  if (!error) return null;
  const formatted = translateAdminError(error, context);

  return (
    <Alert
      variant="destructive"
      role="alert"
      className="space-y-3 rounded-2xl border border-error/25 bg-error/5 p-5 text-foreground shadow-2xs"
    >
      <div className="flex items-start gap-3">
        <CircleAlert
          aria-hidden
          className="mt-0.5 size-5 shrink-0 text-error"
        />
        <div className="min-w-0 flex-1 space-y-2">
          <div>
            <h3 className="text-base font-bold text-error">
              {formatted.title}
            </h3>
            <p className="text-sm text-foreground/90 mt-0.5 leading-relaxed">
              {formatted.summary}
            </p>
          </div>

          {formatted.reasons.length > 0 && (
            <div className="space-y-1.5 rounded-xl border border-error/15 bg-error/5 p-3.5">
              <p className="text-xs font-bold uppercase tracking-wider text-error">
                Chi tiết cần khắc phục:
              </p>
              <ul className="list-inside list-disc space-y-1 text-xs text-foreground/90 leading-relaxed">
                {formatted.reasons.map((reason, i) => (
                  <li key={i}>{reason}</li>
                ))}
              </ul>
            </div>
          )}

          {formatted.nextActions.length > 0 && (
            <div className="space-y-1.5 rounded-xl border border-primary/20 bg-primary/5 p-3.5">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                Việc cần làm tiếp theo:
              </p>
              <ol className="list-inside list-decimal space-y-1 text-xs text-foreground/90 leading-relaxed">
                {formatted.nextActions.map((action, i) => (
                  <li key={i}>{action}</li>
                ))}
              </ol>
            </div>
          )}

          {/* Technical & Support Reference block preserving machine codes for tests & support */}
          {formatted.technicalDetails && (
            <div className="pt-1 text-xs text-text-muted">
              {formatted.technicalDetails.code && (
                <p className="font-mono text-[11px]">
                  Mã lỗi: {formatted.technicalDetails.code}
                </p>
              )}
              {formatted.technicalDetails.details &&
                formatted.technicalDetails.details.length > 0 && (
                  <ul className="list-inside list-disc pt-1 font-mono text-[11px] space-y-0.5 opacity-80">
                    {formatted.technicalDetails.details.map((item, i) => (
                      <li key={i}>
                        <strong>{item.field}</strong>:{' '}
                        {item.messages.join(' ') || item.codes.join(', ')}
                        {item.codes.length > 0 && (
                          <span> ({item.codes.join(', ')})</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              {formatted.technicalDetails.requestId &&
                /^[A-Za-z0-9._:-]{1,100}$/.test(
                  formatted.technicalDetails.requestId,
                ) && (
                  <p className="break-all font-mono text-[11px] pt-1">
                    Mã hỗ trợ: {formatted.technicalDetails.requestId}
                  </p>
                )}
            </div>
          )}
        </div>
      </div>
    </Alert>
  );
}

export function ConfirmAction({
  label,
  ariaLabel,
  description,
  onConfirm,
  disabled = false,
  reason = false,
  context,
  size,
  className,
}: {
  label: string;
  ariaLabel?: string;
  description: string;
  onConfirm: (reason: string) => Promise<void>;
  disabled?: boolean;
  reason?: boolean;
  context?: { topic?: AdminTopic | null; entry?: AdminEntry | null };
  size?: 'default' | 'sm' | 'lg' | 'icon';
  className?: string;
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
          type="button"
          size={size}
          aria-label={ariaLabel}
          className={className ?? `${secondaryButton} gap-1.5`}
          disabled={disabled || busy}
          onClick={() => {
            setError(null);
          }}
        >
          <Icon aria-hidden className="size-4" />
          <span>{label}</span>
        </Button>
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        className="rounded-2xl border-border/80 bg-surface p-6 shadow-card"
        onInteractOutside={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => {
          if (busy) event.preventDefault();
        }}
      >
        <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
          {label}
        </DialogTitle>
        <DialogDescription className="text-sm text-text-muted leading-relaxed">
          {description}
        </DialogDescription>
        <AdminError error={error} context={context} />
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
          className="space-y-4"
        >
          {reason && (
            <Label className="my-2 block space-y-1.5 text-sm font-semibold">
              <span>Lý do từ chối / thu hồi</span>
              <Textarea
                name="reason"
                required
                maxLength={500}
                className={inputClass}
                disabled={busy}
                placeholder="Nhập lý do cụ thể để biên tập viên nắm được căn cứ từ chối..."
              />
            </Label>
          )}
          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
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

export function getFieldColSpanClass(field: Field, totalFields: number): string {
  if (field.colSpan === 'full' || field.kind === 'media') return 'sm:col-span-12';
  if (field.colSpan === 'half') return 'sm:col-span-6';
  if (field.colSpan === 'third') return 'sm:col-span-4';
  if (field.colSpan === 'quarter') return 'sm:col-span-3';

  if (field.kind === 'textarea' || field.kind === 'url') {
    return 'sm:col-span-12';
  }

  if (totalFields === 1) {
    return 'sm:col-span-12';
  }

  // Balanced 2-column layout (50% each on sm+ screens)
  return 'sm:col-span-6';
}

export function EditorForm({
  title,
  fields,
  initial = {},
  onSave,
  disabled = false,
  submitLabel = 'Lưu bản nháp',
  context,
}: {
  title: string;
  fields: Field[];
  initial?: Record<string, unknown>;
  onSave: (input: AdminInput) => Promise<void>;
  disabled?: boolean;
  submitLabel?: string;
  context?: { topic?: AdminTopic | null; entry?: AdminEntry | null };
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
  const [selectedMediaMap, setSelectedMediaMap] = useState<
    Record<string, AdminMedia | null>
  >(() => {
    const map: Record<string, AdminMedia | null> = {};
    for (const field of fields) {
      if (field.kind === 'media') {
        const raw = initial as Record<string, unknown>;
        const match =
          raw[field.name.replace(/Id$/, '')] ??
          raw[field.name + 'Media'] ??
          (field.mediaType === 'AUDIO' ? raw.pronunciationAudio : raw.imageMedia);
        if (match && typeof match === 'object') {
          map[field.name] = match as AdminMedia;
        } else {
          map[field.name] = null;
        }
      }
    }
    return map;
  });
  const [autoSlug, setAutoSlug] = useState<boolean>(() => {
    const hasSlugField = fields.some((f) => f.name === 'slug');
    const hasExistingSlug = !!initial['slug'];
    return hasSlugField && !hasExistingSlug;
  });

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

  // Focus first invalid field when an error occurs
  function focusFirstError(fieldName?: string) {
    if (!fieldName) return;
    setTimeout(() => {
      const el = document.getElementById(`${prefix}-${fieldName}`);
      if (el) {
        el.focus();
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 50);
  }

  return (
    <>
      <Card asChild>
        <form
          noValidate
          className="space-y-6 rounded-2xl border border-border/80 bg-surface p-6 sm:p-8 shadow-xs"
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
              if (field.kind === 'media') {
                // Handled directly: value is either valid media ID or empty (which becomes null if nullable)
              } else if (field.required && !value) message = 'Trường này là bắt buộc.';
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
              else if (
                value &&
                field.kind === 'url' &&
                (!safeMediaUrl(value) || !value.startsWith('https://'))
              )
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

              if (field.kind === 'media') {
                input[field.name] = value || (field.nullable ? null : '');
              } else if (message)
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
              focusFirstError(issues[0]?.field);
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
              if (e instanceof ApiClientError && e.details.length > 0) {
                focusFirstError(e.details[0]?.field);
              }
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 pb-4">
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              {title}
            </h2>
            {dirty && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                <AlertTriangle
                  aria-hidden
                  className="size-3.5 text-amber-600"
                />
                Có thay đổi chưa lưu
              </span>
            )}
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-5 sm:grid-cols-12">
            {fields.map((field) => {
              const errorDetails =
                error instanceof ApiClientError
                  ? error.details.filter((item) => item.field === field.name)
                  : [];
              const isInvalid = errorDetails.length > 0;
              const errorMessage = isInvalid
                ? errorDetails
                    .map((item) => item.messages.join(' ') || item.codes.join(', '))
                    .join(' ')
                : undefined;

              if (field.kind === 'media') {
                return (
                  <div
                    key={field.name}
                    className={`flex flex-col justify-start min-w-0 space-y-1.5 ${getFieldColSpanClass(field, fields.length)}`}
                  >
                    <AdminMediaField
                      name={field.name}
                      label={field.label}
                      mode={field.mediaType === 'AUDIO' ? 'audio' : 'image'}
                      value={values[field.name] || null}
                      media={selectedMediaMap[field.name] ?? null}
                      disabled={disabled || busy}
                      title={field.mediaTitle}
                      pickerTitle={field.mediaPickerTitle}
                      description={field.mediaDescription}
                      contextHint={field.mediaContextHint}
                      mediaContext={field.mediaContext}
                      helperText={field.helperText}
                      error={isInvalid ? errorMessage : undefined}
                      onChange={(mediaId, mediaObj) => {
                        setValues((prev) => ({
                          ...prev,
                          [field.name]: mediaId ?? '',
                        }));
                        setSelectedMediaMap((prev) => ({
                          ...prev,
                          [field.name]: mediaObj,
                        }));
                        setDirty(true);
                        setSaved(false);
                      }}
                    />
                  </div>
                );
              }

              const props = {
                id: `${prefix}-${field.name}`,
                name: field.name,
                value: values[field.name] ?? '',
                disabled: disabled || busy,
                required: field.required,
                'aria-invalid': isInvalid ? (true as const) : undefined,
                'aria-describedby': isInvalid
                  ? `${prefix}-${field.name}-error`
                  : field.helperText
                    ? `${prefix}-${field.name}-desc`
                    : undefined,
                className: inputClass,
                onChange: (
                  event: React.ChangeEvent<
                    HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
                  >,
                ) => {
                  const newVal = event.target.value;
                  const nextValues = { ...values, [field.name]: newVal };

                  // Smart Slug Automation: when title changes and autoSlug is active
                  if (field.name === 'title' && autoSlug) {
                    const hasSlugField = fields.some((f) => f.name === 'slug');
                    if (hasSlugField) {
                      nextValues.slug = generateSlug(newVal);
                    }
                  }

                  // If user manually edits slug, disable automatic overwriting
                  if (field.name === 'slug') {
                    setAutoSlug(false);
                  }

                  setValues(nextValues);
                  setDirty(true);
                  setSaved(false);
                },
              };

              return (
                <div
                  key={field.name}
                  className={`flex flex-col justify-start min-w-0 space-y-1.5 ${getFieldColSpanClass(field, fields.length)}`}
                >
                  <div className="flex items-center justify-between gap-2 min-h-6">
                    <Label
                      className="block text-sm font-semibold text-foreground"
                      htmlFor={props.id}
                    >
                      {field.label}
                      {field.required ? ' *' : ''}
                    </Label>

                    {/* Slug automation indicator / control */}
                    {field.name === 'slug' && (
                      <div className="flex items-center gap-1.5">
                        {autoSlug ? (
                          <span className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                            <Sparkles className="size-3" aria-hidden />
                            Tự động từ tên
                          </span>
                        ) : (
                          <button
                            type="button"
                            aria-label="Tự động tạo slug"
                            onClick={() => {
                              setAutoSlug(true);
                              setValues((v) => ({
                                ...v,
                                slug: generateSlug(v.title ?? ''),
                              }));
                              setDirty(true);
                            }}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
                          >
                            <RefreshCw className="size-3" aria-hidden />
                            <span>Tạo lại từ tên</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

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
                    <Textarea
                      {...props}
                      maxLength={field.max}
                      rows={3}
                      placeholder={field.placeholder}
                    />
                  ) : (
                    <Input
                      {...props}
                      type={field.kind === 'order' ? 'number' : 'text'}
                      min={field.kind === 'order' ? 0 : undefined}
                      max={field.kind === 'order' ? 100000 : undefined}
                      maxLength={field.max}
                      placeholder={field.placeholder}
                    />
                  )}

                  {field.helperText && !isInvalid && (
                    <p
                      id={`${props.id}-desc`}
                      className="text-xs text-text-muted leading-normal"
                    >
                      {field.helperText}
                    </p>
                  )}

                  {isInvalid && (
                    <p
                      id={`${props.id}-error`}
                      className="flex items-center gap-1 text-xs font-semibold text-error"
                    >
                      <CircleAlert aria-hidden className="size-3 shrink-0" />
                      <span>
                        {errorDetails
                          .flatMap((item) => item.messages)
                          .join(' ')}
                      </span>
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          <AdminError error={error} context={context} />

          {saved && (
            <p
              role="status"
              className="flex items-center gap-1.5 text-sm font-semibold text-success"
            >
              <CheckCircle2 aria-hidden className="size-4" />
              Máy chủ đã xác nhận lưu.
            </p>
          )}

          <div className="flex items-center gap-3 border-t border-border/50 pt-4">
            <Button
              className={`${primaryButton} gap-2`}
              disabled={disabled || busy}
            >
              <Save aria-hidden className="size-4" />
              <span>{busy ? 'Đang lưu…' : submitLabel}</span>
            </Button>
            {dirty && (
              <span className="text-xs text-text-muted">
                Có thay đổi chưa lưu
              </span>
            )}
          </div>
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
          className="rounded-2xl border-border/80 bg-surface p-6 shadow-card"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            leaveTrigger.current?.focus();
          }}
        >
          <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
            Có thay đổi chưa lưu
          </DialogTitle>
          <DialogDescription className="text-sm text-text-muted leading-relaxed">
            Rời trang sẽ bỏ các thay đổi chưa lưu. Bạn muốn tiếp tục biên tập
            hay rời trang?
          </DialogDescription>
          <div className="flex flex-wrap justify-end gap-3 pt-3">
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
