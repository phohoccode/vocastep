'use client';

import { useId, useState, useCallback, useRef } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Badge } from '@/components/ui/badge';
import {
  FilePlus2,
  Save,
  CircleAlert,
  LoaderCircle,
  ImageIcon,
  Volume2,
  AlertTriangle,
  Globe,
  Shield,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { adminApi, type AdminInput } from '@/lib/admin-api';
import { ApiClientError } from '@/lib/api-client';
import type { AdminMedia } from '@/lib/admin-types';
import { AdminError, safeMediaUrl } from './admin-controls';
import { inputClass, primaryButton, secondaryButton } from '@/components/ui';

export interface MediaCreateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: (media: AdminMedia) => void;
}

interface FormState {
  type: 'IMAGE' | 'AUDIO';
  publicUrl: string;
  storageKey: string;
  mimeType: string;
  altText: string;
  locale: string;
  accent: string;
  source: string;
  license: string;
  attribution: string;
}

const initialFormState: FormState = {
  type: 'IMAGE',
  publicUrl: '',
  storageKey: '',
  mimeType: '',
  altText: '',
  locale: '',
  accent: '',
  source: '',
  license: '',
  attribution: '',
};

export function MediaCreateModal({
  open,
  onOpenChange,
  onSuccess,
}: MediaCreateModalProps) {
  const { session } = useAuth();
  const prefix = useId();

  const [form, setForm] = useState<FormState>(initialFormState);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const submittingRef = useRef(false);

  // Dirty detection: check if any field has been filled
  const isDirty =
    form.publicUrl.trim() !== '' ||
    form.storageKey.trim() !== '' ||
    form.mimeType.trim() !== '' ||
    form.altText.trim() !== '' ||
    form.locale.trim() !== '' ||
    form.accent.trim() !== '' ||
    form.source.trim() !== '' ||
    form.license.trim() !== '' ||
    form.attribution.trim() !== '' ||
    form.type !== 'IMAGE';

  const resetForm = useCallback(() => {
    setForm(initialFormState);
    setError(null);
    setBusy(false);
    submittingRef.current = false;
  }, []);

  const handleRequestClose = useCallback(
    (nextOpen: boolean) => {
      if (nextOpen) return;
      if (busy) return;
      if (isDirty) {
        setConfirmCloseOpen(true);
      } else {
        resetForm();
        onOpenChange(false);
      }
    },
    [busy, isDirty, onOpenChange, resetForm],
  );

  const focusFirstError = useCallback((fieldName?: string) => {
    if (!fieldName) return;
    setTimeout(() => {
      const el = document.getElementById(`${prefix}-${fieldName}`);
      if (el) {
        el.focus();
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 50);
  }, [prefix]);

  const handleChange = (
    field: keyof FormState,
    value: string,
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || submittingRef.current) return;

    // Validate fields according to backend contract
    const issues: {
      field: string;
      codes: string[];
      messages: string[];
    }[] = [];

    const trimmedUrl = form.publicUrl.trim();
    const trimmedStorageKey = form.storageKey.trim();
    const trimmedMime = form.mimeType.trim();
    const trimmedAlt = form.altText.trim();
    const trimmedLocale = form.locale.trim();
    const trimmedAccent = form.accent.trim();
    const trimmedSource = form.source.trim();
    const trimmedLicense = form.license.trim();
    const trimmedAttribution = form.attribution.trim();

    // Type is required
    if (!form.type) {
      issues.push({
        field: 'type',
        codes: ['required'],
        messages: ['Loại media là bắt buộc.'],
      });
    }

    // URL validation if provided
    if (trimmedUrl) {
      if (!trimmedUrl.startsWith('https://') || !safeMediaUrl(trimmedUrl)) {
        issues.push({
          field: 'publicUrl',
          codes: ['invalid_url'],
          messages: ['Dùng HTTPS không có thông tin đăng nhập, query hoặc fragment.'],
        });
      } else if (trimmedUrl.length > 2048) {
        issues.push({
          field: 'publicUrl',
          codes: ['max'],
          messages: ['Tối đa 2048 ký tự.'],
        });
      }
    }

    // Storage key validation: cannot start with vocastep-media/ (backend rule)
    if (trimmedStorageKey) {
      if (trimmedStorageKey.startsWith('vocastep-media/')) {
        issues.push({
          field: 'storageKey',
          codes: ['managedAsset'],
          messages: ['Dùng quy trình upload để tạo tệp lưu trữ nội bộ.'],
        });
      } else if (trimmedStorageKey.length > 512) {
        issues.push({
          field: 'storageKey',
          codes: ['max'],
          messages: ['Tối đa 512 ký tự.'],
        });
      }
    }

    if (trimmedMime && trimmedMime.length > 120) {
      issues.push({
        field: 'mimeType',
        codes: ['max'],
        messages: ['Tối đa 120 ký tự.'],
      });
    }

    // Conditional validations by media type
    if (form.type === 'IMAGE') {
      if (trimmedAlt && trimmedAlt.length > 255) {
        issues.push({
          field: 'altText',
          codes: ['max'],
          messages: ['Tối đa 255 ký tự.'],
        });
      }
    } else if (form.type === 'AUDIO') {
      if (trimmedLocale && trimmedLocale.length > 20) {
        issues.push({
          field: 'locale',
          codes: ['max'],
          messages: ['Tối đa 20 ký tự.'],
        });
      }
      if (trimmedAccent && trimmedAccent.length > 60) {
        issues.push({
          field: 'accent',
          codes: ['max'],
          messages: ['Tối đa 60 ký tự.'],
        });
      }
    }

    // Source, license, attribution length checks
    if (trimmedSource && trimmedSource.length > 255) {
      issues.push({
        field: 'source',
        codes: ['max'],
        messages: ['Tối đa 255 ký tự.'],
      });
    }
    if (trimmedLicense && trimmedLicense.length > 120) {
      issues.push({
        field: 'license',
        codes: ['max'],
        messages: ['Tối đa 120 ký tự.'],
      });
    }
    if (trimmedAttribution && trimmedAttribution.length > 500) {
      issues.push({
        field: 'attribution',
        codes: ['max'],
        messages: ['Tối đa 500 ký tự.'],
      });
    }

    if (issues.length > 0) {
      setError(
        new ApiClientError(
          400,
          'VALIDATION_ERROR',
          'Dữ liệu nhập chưa hợp lệ.',
          issues,
        ),
      );
      focusFirstError(issues[0]?.field);
      return;
    }

    submittingRef.current = true;
    setBusy(true);
    setError(null);

    const input: AdminInput = {
      type: form.type,
      ...(trimmedUrl ? { publicUrl: trimmedUrl } : {}),
      ...(trimmedStorageKey ? { storageKey: trimmedStorageKey } : {}),
      ...(trimmedMime ? { mimeType: trimmedMime } : {}),
      ...(form.type === 'IMAGE' && trimmedAlt ? { altText: trimmedAlt } : {}),
      ...(form.type === 'AUDIO' && trimmedLocale ? { locale: trimmedLocale } : {}),
      ...(form.type === 'AUDIO' && trimmedAccent ? { accent: trimmedAccent } : {}),
      ...(trimmedSource ? { source: trimmedSource } : {}),
      ...(trimmedLicense ? { license: trimmedLicense } : {}),
      ...(trimmedAttribution ? { attribution: trimmedAttribution } : {}),
    };

    try {
      const { data } = await session.authenticated((token) =>
        adminApi.createMedia(token, input),
      );
      resetForm();
      onOpenChange(false);
      onSuccess?.(data);
    } catch (e) {
      setError(e);
      if (e instanceof ApiClientError && e.details.length > 0) {
        focusFirstError(e.details[0]?.field);
      }
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  };

  const getFieldError = (name: string): string | undefined => {
    if (error instanceof ApiClientError) {
      const match = error.details.filter((item) => item.field === name);
      if (match.length > 0) {
        return match.flatMap((item) => item.messages).join(' ');
      }
    }
    return undefined;
  };

  const typeError = getFieldError('type');
  const urlError = getFieldError('publicUrl');
  const storageKeyError = getFieldError('storageKey');
  const mimeError = getFieldError('mimeType');
  const altError = getFieldError('altText');
  const localeError = getFieldError('locale');
  const accentError = getFieldError('accent');
  const sourceError = getFieldError('source');
  const licenseError = getFieldError('license');
  const attributionError = getFieldError('attribution');

  return (
    <>
      <Dialog open={open} onOpenChange={handleRequestClose}>
        <DialogContent
          className="max-h-[92vh] max-w-2xl flex flex-col p-0 rounded-2xl border-border/80 bg-surface shadow-card overflow-hidden"
          onEscapeKeyDown={(e) => {
            if (busy) {
              e.preventDefault();
              return;
            }
            if (isDirty) {
              e.preventDefault();
              setConfirmCloseOpen(true);
            }
          }}
          onInteractOutside={(e) => {
            if (busy || isDirty) {
              e.preventDefault();
              if (isDirty && !busy) setConfirmCloseOpen(true);
            }
          }}
        >
          <form
            id="create-media-form"
            aria-label="Tạo metadata media"
            noValidate
            onSubmit={handleSubmit}
            className="flex flex-col flex-1 min-h-0 overflow-hidden"
          >
            {/* Header */}
            <DialogHeader className="p-5 sm:p-6 border-b border-border/40 shrink-0">
              <div className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <FilePlus2 className="size-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
                      Tạo metadata media
                    </DialogTitle>
                    <Badge
                      variant="outline"
                      className="border-amber-300 bg-amber-500/10 text-[11px] font-bold text-amber-700"
                    >
                      DRAFT · Chờ duyệt
                    </Badge>
                  </div>
                  <DialogDescription className="text-xs text-text-muted mt-1 leading-relaxed">
                    Đăng ký metadata cho media HTTPS bên ngoài. Tệp lưu ở trạng thái nháp; quản trị viên phải duyệt bản quyền riêng trước khi xuất bản.
                  </DialogDescription>
                </div>
              </div>
            </DialogHeader>

            {/* Form Body - Scrollable */}
            <div className="overflow-y-auto p-5 sm:p-6 space-y-5 flex-1 min-w-0">
              {error && !(error instanceof ApiClientError && error.details.length > 0) ? (
                <AdminError error={error} />
              ) : null}

              {/* Type Selection */}
              <div className="space-y-1.5 min-w-0">
                <span className="block text-sm font-semibold text-foreground">
                  Loại media *
                </span>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => handleChange('type', 'IMAGE')}
                    className={`flex items-center justify-center gap-2 rounded-xl border p-3 text-sm font-semibold transition-all cursor-pointer ${
                      form.type === 'IMAGE'
                        ? 'border-primary bg-primary/10 text-primary shadow-xs'
                        : 'border-border/80 bg-surface text-text-muted hover:border-border hover:bg-muted/40'
                    }`}
                  >
                    <ImageIcon className="size-4 shrink-0" aria-hidden />
                    <span>IMAGE (Hình ảnh)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleChange('type', 'AUDIO')}
                    className={`flex items-center justify-center gap-2 rounded-xl border p-3 text-sm font-semibold transition-all cursor-pointer ${
                      form.type === 'AUDIO'
                        ? 'border-primary bg-primary/10 text-primary shadow-xs'
                        : 'border-border/80 bg-surface text-text-muted hover:border-border hover:bg-muted/40'
                    }`}
                  >
                    <Volume2 className="size-4 shrink-0" aria-hidden />
                    <span>AUDIO (Âm thanh)</span>
                  </button>
                </div>
                {/* Fallback NativeSelect for automated test selectors and full accessibility */}
                <div className="sr-only">
                  <Label htmlFor={`${prefix}-type`}>Loại media</Label>
                  <NativeSelect
                    id={`${prefix}-type`}
                    name="type"
                    value={form.type}
                    onChange={(e) =>
                      handleChange('type', e.target.value as 'IMAGE' | 'AUDIO')
                    }
                  >
                    <option value="IMAGE">IMAGE</option>
                    <option value="AUDIO">AUDIO</option>
                  </NativeSelect>
                </div>
                {typeError && (
                  <p className="flex items-center gap-1 text-xs font-semibold text-error">
                    <CircleAlert aria-hidden className="size-3 shrink-0" />
                    <span>{typeError}</span>
                  </p>
                )}
              </div>

              {/* Group 1: Đường dẫn & Lưu trữ */}
              <div className="rounded-xl border border-border/60 bg-muted/20 p-4 space-y-4 min-w-0">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-muted">
                  <Globe className="size-3.5 text-primary" aria-hidden />
                  <span>Đường dẫn & Kiểu dữ liệu</span>
                </div>

                <div className="space-y-1.5 min-w-0">
                  <Label
                    htmlFor={`${prefix}-publicUrl`}
                    className="block text-sm font-semibold text-foreground"
                  >
                    URL HTTPS công khai
                  </Label>
                  <Input
                    id={`${prefix}-publicUrl`}
                    name="publicUrl"
                    type="url"
                    value={form.publicUrl}
                    onChange={(e) => handleChange('publicUrl', e.target.value)}
                    disabled={busy}
                    placeholder="https://example.com/media/sample.jpg"
                    maxLength={2048}
                    className={inputClass}
                    aria-invalid={!!urlError}
                    aria-describedby={
                      urlError
                        ? `${prefix}-publicUrl-error`
                        : `${prefix}-publicUrl-desc`
                    }
                  />
                  <p
                    id={`${prefix}-publicUrl-desc`}
                    className="text-xs text-text-muted leading-relaxed"
                  >
                    Đường dẫn HTTPS an toàn trực tiếp tới tệp (không query params, không token).
                  </p>
                  {urlError && (
                    <p
                      id={`${prefix}-publicUrl-error`}
                      className="flex items-center gap-1 text-xs font-semibold text-error"
                    >
                      <CircleAlert aria-hidden className="size-3 shrink-0" />
                      <span>{urlError}</span>
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
                  <div className="space-y-1.5 min-w-0">
                    <Label
                      htmlFor={`${prefix}-mimeType`}
                      className="block text-sm font-semibold text-foreground"
                    >
                      MIME type
                    </Label>
                    <Input
                      id={`${prefix}-mimeType`}
                      name="mimeType"
                      value={form.mimeType}
                      onChange={(e) => handleChange('mimeType', e.target.value)}
                      disabled={busy}
                      placeholder={
                        form.type === 'IMAGE'
                          ? 'image/jpeg, image/png, image/webp'
                          : 'audio/mpeg, audio/wav, audio/ogg'
                      }
                      maxLength={120}
                      className={inputClass}
                      aria-invalid={!!mimeError}
                      aria-describedby={
                        mimeError
                          ? `${prefix}-mimeType-error`
                          : `${prefix}-mimeType-desc`
                      }
                    />
                    <p
                      id={`${prefix}-mimeType-desc`}
                      className="text-xs text-text-muted"
                    >
                      Định dạng MIME chuẩn của tệp.
                    </p>
                    {mimeError && (
                      <p
                        id={`${prefix}-mimeType-error`}
                        className="flex items-center gap-1 text-xs font-semibold text-error"
                      >
                        <CircleAlert aria-hidden className="size-3 shrink-0" />
                        <span>{mimeError}</span>
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <Label
                      htmlFor={`${prefix}-storageKey`}
                      className="block text-sm font-semibold text-foreground"
                    >
                      Storage key (nếu có)
                    </Label>
                    <Input
                      id={`${prefix}-storageKey`}
                      name="storageKey"
                      value={form.storageKey}
                      onChange={(e) => handleChange('storageKey', e.target.value)}
                      disabled={busy}
                      placeholder="external-store/asset-key"
                      maxLength={512}
                      className={inputClass}
                      aria-invalid={!!storageKeyError}
                      aria-describedby={
                        storageKeyError
                          ? `${prefix}-storageKey-error`
                          : `${prefix}-storageKey-desc`
                      }
                    />
                    <p
                      id={`${prefix}-storageKey-desc`}
                      className="text-xs text-text-muted"
                    >
                      Chỉ dùng khi liên kết storage bên ngoài (không bắt đầu bằng vocastep-media/).
                    </p>
                    {storageKeyError && (
                      <p
                        id={`${prefix}-storageKey-error`}
                        className="flex items-center gap-1 text-xs font-semibold text-error"
                      >
                        <CircleAlert aria-hidden className="size-3 shrink-0" />
                        <span>{storageKeyError}</span>
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Group 2: Trường theo loại media (IMAGE vs AUDIO) */}
              {form.type === 'IMAGE' ? (
                <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-4 min-w-0">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
                    <ImageIcon className="size-3.5" aria-hidden />
                    <span>Thông tin hình ảnh</span>
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <Label
                      htmlFor={`${prefix}-altText`}
                      className="block text-sm font-semibold text-foreground"
                    >
                      Mô tả ảnh (alt text)
                    </Label>
                    <Input
                      id={`${prefix}-altText`}
                      name="altText"
                      value={form.altText}
                      onChange={(e) => handleChange('altText', e.target.value)}
                      disabled={busy}
                      placeholder="VD: Quả táo đỏ tươi trên nền trắng..."
                      maxLength={255}
                      className={inputClass}
                      aria-invalid={!!altError}
                      aria-describedby={
                        altError
                          ? `${prefix}-altText-error`
                          : `${prefix}-altText-desc`
                      }
                    />
                    <p
                      id={`${prefix}-altText-desc`}
                      className="text-xs text-text-muted leading-relaxed"
                    >
                      Mô tả nội dung hình ảnh phục vụ trợ năng và tìm kiếm.
                    </p>
                    {altError && (
                      <p
                        id={`${prefix}-altText-error`}
                        className="flex items-center gap-1 text-xs font-semibold text-error"
                      >
                        <CircleAlert aria-hidden className="size-3 shrink-0" />
                        <span>{altError}</span>
                      </p>
                    )}
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-4 min-w-0">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
                    <Volume2 className="size-3.5" aria-hidden />
                    <span>Thông tin âm thanh & Giọng đọc</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
                    <div className="space-y-1.5 min-w-0">
                      <Label
                        htmlFor={`${prefix}-locale`}
                        className="block text-sm font-semibold text-foreground"
                      >
                        Locale audio
                      </Label>
                      <Input
                        id={`${prefix}-locale`}
                        name="locale"
                        value={form.locale}
                        onChange={(e) => handleChange('locale', e.target.value)}
                        disabled={busy}
                        placeholder="en-US, en-GB, vi-VN..."
                        maxLength={20}
                        className={inputClass}
                        aria-invalid={!!localeError}
                        aria-describedby={
                          localeError
                            ? `${prefix}-locale-error`
                            : `${prefix}-locale-desc`
                        }
                      />
                      <p
                        id={`${prefix}-locale-desc`}
                        className="text-xs text-text-muted"
                      >
                        Mã ngôn ngữ và vùng phát âm chuẩn.
                      </p>
                      {localeError && (
                        <p
                          id={`${prefix}-locale-error`}
                          className="flex items-center gap-1 text-xs font-semibold text-error"
                        >
                          <CircleAlert aria-hidden className="size-3 shrink-0" />
                          <span>{localeError}</span>
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5 min-w-0">
                      <Label
                        htmlFor={`${prefix}-accent`}
                        className="block text-sm font-semibold text-foreground"
                      >
                        Giọng đọc (Voice / Accent)
                      </Label>
                      <Input
                        id={`${prefix}-accent`}
                        name="accent"
                        value={form.accent}
                        onChange={(e) => handleChange('accent', e.target.value)}
                        disabled={busy}
                        placeholder="American, British, Oxford..."
                        maxLength={60}
                        className={inputClass}
                        aria-invalid={!!accentError}
                        aria-describedby={
                          accentError
                            ? `${prefix}-accent-error`
                            : `${prefix}-accent-desc`
                        }
                      />
                      <p
                        id={`${prefix}-accent-desc`}
                        className="text-xs text-text-muted"
                      >
                        Mô tả đặc trưng ngữ điệu, giọng đọc.
                      </p>
                      {accentError && (
                        <p
                          id={`${prefix}-accent-error`}
                          className="flex items-center gap-1 text-xs font-semibold text-error"
                        >
                          <CircleAlert aria-hidden className="size-3 shrink-0" />
                          <span>{accentError}</span>
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Group 3: Bản quyền, Nguồn & Ghi công */}
              <div className="rounded-xl border border-border/60 bg-muted/20 p-4 space-y-4 min-w-0">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-muted">
                  <Shield className="size-3.5 text-primary" aria-hidden />
                  <span>Bản quyền, Giấy phép & Ghi công</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
                  <div className="space-y-1.5 min-w-0">
                    <Label
                      htmlFor={`${prefix}-source`}
                      className="block text-sm font-semibold text-foreground"
                    >
                      Nguồn nội dung
                    </Label>
                    <Input
                      id={`${prefix}-source`}
                      name="source"
                      value={form.source}
                      onChange={(e) => handleChange('source', e.target.value)}
                      disabled={busy}
                      placeholder="Unsplash, Cambridge, Tự sản xuất..."
                      maxLength={255}
                      className={inputClass}
                      aria-invalid={!!sourceError}
                      aria-describedby={
                        sourceError
                          ? `${prefix}-source-error`
                          : `${prefix}-source-desc`
                      }
                    />
                    <p
                      id={`${prefix}-source-desc`}
                      className="text-xs text-text-muted"
                    >
                      Nguồn cung cấp hình ảnh hoặc âm thanh.
                    </p>
                    {sourceError && (
                      <p
                        id={`${prefix}-source-error`}
                        className="flex items-center gap-1 text-xs font-semibold text-error"
                      >
                        <CircleAlert aria-hidden className="size-3 shrink-0" />
                        <span>{sourceError}</span>
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5 min-w-0">
                    <Label
                      htmlFor={`${prefix}-license`}
                      className="block text-sm font-semibold text-foreground"
                    >
                      Giấy phép sử dụng
                    </Label>
                    <Input
                      id={`${prefix}-license`}
                      name="license"
                      value={form.license}
                      onChange={(e) => handleChange('license', e.target.value)}
                      disabled={busy}
                      placeholder="CC0, CC-BY 4.0, Editorial License..."
                      maxLength={120}
                      className={inputClass}
                      aria-invalid={!!licenseError}
                      aria-describedby={
                        licenseError
                          ? `${prefix}-license-error`
                          : `${prefix}-license-desc`
                      }
                    />
                    <p
                      id={`${prefix}-license-desc`}
                      className="text-xs text-text-muted"
                    >
                      Căn cứ pháp lý cho phép sử dụng.
                    </p>
                    {licenseError && (
                      <p
                        id={`${prefix}-license-error`}
                        className="flex items-center gap-1 text-xs font-semibold text-error"
                      >
                        <CircleAlert aria-hidden className="size-3 shrink-0" />
                        <span>{licenseError}</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5 min-w-0">
                  <Label
                    htmlFor={`${prefix}-attribution`}
                    className="block text-sm font-semibold text-foreground"
                  >
                    Thông tin ghi công
                  </Label>
                  <Textarea
                    id={`${prefix}-attribution`}
                    name="attribution"
                    rows={2}
                    value={form.attribution}
                    onChange={(e) => handleChange('attribution', e.target.value)}
                    disabled={busy}
                    placeholder="Photo by Author on Platform..."
                    maxLength={500}
                    className={inputClass}
                    aria-invalid={!!attributionError}
                    aria-describedby={
                      attributionError
                        ? `${prefix}-attribution-error`
                        : `${prefix}-attribution-desc`
                    }
                  />
                  <p
                    id={`${prefix}-attribution-desc`}
                    className="text-xs text-text-muted leading-relaxed"
                  >
                    Ghi nhận tác giả và bản quyền theo yêu cầu của giấy phép.
                  </p>
                  {attributionError && (
                    <p
                      id={`${prefix}-attribution-error`}
                      className="flex items-center gap-1 text-xs font-semibold text-error"
                    >
                      <CircleAlert aria-hidden className="size-3 shrink-0" />
                      <span>{attributionError}</span>
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="shrink-0 border-t border-border bg-muted/40 px-5 py-4 sm:px-6 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-text-muted">
                <Shield className="size-3.5 text-primary shrink-0" aria-hidden />
                <span>
                  Lưu ở trạng thái <strong className="text-foreground">Nháp</strong>
                </span>
              </div>
              <div className="flex items-center justify-end gap-3 w-full sm:w-auto">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => handleRequestClose(false)}
                  className={`${secondaryButton} h-10 px-5 text-sm font-medium`}
                >
                  Hủy
                </Button>
                <Button
                  type="submit"
                  disabled={busy}
                  className={`${primaryButton} h-10 px-5 text-sm font-semibold gap-2 shadow-xs`}
                >
                  {busy ? (
                    <>
                      <LoaderCircle className="size-4 animate-spin text-primary-foreground" />
                      <span>Đang tạo metadata…</span>
                    </>
                  ) : (
                    <>
                      <Save aria-hidden className="size-4" />
                      <span>Lưu bản nháp</span>
                    </>
                  )}
                </Button>
              </div>
            </div>
            </form>
          </DialogContent>
      </Dialog>

      {/* Unsaved Changes Confirmation Dialog */}
      <Dialog open={confirmCloseOpen} onOpenChange={setConfirmCloseOpen}>
        <DialogContent className="max-w-md rounded-2xl border-border/80 bg-surface p-6 shadow-card">
          <DialogHeader>
            <div className="flex items-center gap-2.5 text-amber-600">
              <AlertTriangle className="size-5 shrink-0" aria-hidden />
              <DialogTitle className="text-lg font-bold text-foreground">
                Bỏ các thay đổi chưa lưu?
              </DialogTitle>
            </div>
            <DialogDescription className="text-sm text-text-muted mt-2 leading-relaxed">
              Bạn đã nhập thông tin trong form tạo metadata. Nếu đóng bây giờ, các thông tin này sẽ bị hủy bỏ.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap items-center justify-end gap-3 pt-4">
            <Button
              type="button"
              variant="outline"
              className={secondaryButton}
              onClick={() => setConfirmCloseOpen(false)}
            >
              Tiếp tục chỉnh sửa
            </Button>
            <Button
              type="button"
              className="rounded-control bg-destructive text-destructive-foreground hover:bg-destructive/90 text-white"
              onClick={() => {
                setConfirmCloseOpen(false);
                resetForm();
                onOpenChange(false);
              }}
            >
              Bỏ thay đổi & Đóng
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
