'use client';

import { useId, useState, useCallback, useRef, useEffect } from 'react';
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
  FolderPlus,
  Sparkles,
  RefreshCw,
  Save,
  ArrowRight,
  CircleAlert,
  LoaderCircle,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { adminApi, type AdminInput } from '@/lib/admin-api';
import { ApiClientError } from '@/lib/api-client';
import type { AdminTopic } from '@/lib/admin-types';
import { CEFR_CODES } from '@/lib/types';
import { AdminError } from './admin-controls';
import { generateSlug } from './admin-errors';
import { inputClass, primaryButton, secondaryButton } from '@/components/ui';

export interface TopicCreateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: (topic: AdminTopic, mode: 'stay' | 'edit') => void;
}

export function TopicCreateModal({
  open,
  onOpenChange,
  onSuccess,
}: TopicCreateModalProps) {
  const { session } = useAuth();
  const prefix = useId();

  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [autoSlug, setAutoSlug] = useState(true);
  const [cefrLevel, setCefrLevel] = useState('');
  const [displayOrder, setDisplayOrder] = useState('');
  const [description, setDescription] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const submittingModeRef = useRef<'stay' | 'edit'>('stay');

  // Reset form when modal opens
  useEffect(() => {
    if (open) {
      setTitle('');
      setSlug('');
      setAutoSlug(true);
      setCefrLevel('');
      setDisplayOrder('');
      setDescription('');
      setError(null);
      setBusy(false);
      setTouched({});
    }
  }, [open]);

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

  const handleSubmit = async (mode: 'stay' | 'edit') => {
    if (busy) return;
    submittingModeRef.current = mode;

    // Validate fields
    const issues: {
      field: string;
      codes: string[];
      messages: string[];
    }[] = [];

    const trimmedTitle = title.trim();
    const trimmedSlug = slug.trim();
    const trimmedDesc = description.trim();
    const trimmedOrder = displayOrder.trim();

    if (!trimmedTitle) {
      issues.push({
        field: 'title',
        codes: ['required'],
        messages: ['Trường này là bắt buộc.'],
      });
    } else if (trimmedTitle.length > 160) {
      issues.push({
        field: 'title',
        codes: ['max'],
        messages: ['Tối đa 160 ký tự.'],
      });
    }

    if (!trimmedSlug) {
      issues.push({
        field: 'slug',
        codes: ['required'],
        messages: ['Trường này là bắt buộc.'],
      });
    } else if (trimmedSlug.length > 120) {
      issues.push({
        field: 'slug',
        codes: ['max'],
        messages: ['Tối đa 120 ký tự.'],
      });
    } else if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(trimmedSlug.toLowerCase())) {
      issues.push({
        field: 'slug',
        codes: ['invalid'],
        messages: ['Slug dùng chữ thường không dấu, số và dấu gạch nối đơn.'],
      });
    }

    if (!cefrLevel) {
      issues.push({
        field: 'cefrLevel',
        codes: ['required'],
        messages: ['Trường này là bắt buộc.'],
      });
    }

    if (!trimmedDesc) {
      issues.push({
        field: 'description',
        codes: ['required'],
        messages: ['Trường này là bắt buộc.'],
      });
    } else if (trimmedDesc.length > 500) {
      issues.push({
        field: 'description',
        codes: ['max'],
        messages: ['Tối đa 500 ký tự.'],
      });
    }

    if (trimmedOrder) {
      if (!/^\d+$/.test(trimmedOrder) || Number(trimmedOrder) > 100000) {
        issues.push({
          field: 'displayOrder',
          codes: ['invalid'],
          messages: ['Nhập số nguyên từ 0 đến 100000.'],
        });
      }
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
      setTouched({
        title: true,
        slug: true,
        cefrLevel: true,
        description: true,
        displayOrder: true,
      });
      focusFirstError(issues[0]?.field);
      return;
    }

    setBusy(true);
    setError(null);

    const input: AdminInput = {
      title: trimmedTitle,
      slug: trimmedSlug.toLowerCase(),
      cefrLevel,
      description: trimmedDesc,
      ...(trimmedOrder ? { displayOrder: Number(trimmedOrder) } : {}),
    };

    try {
      const { data } = await session.authenticated((token) =>
        adminApi.createTopic(token, input),
      );
      onOpenChange(false);
      onSuccess?.(data, mode);
    } catch (e) {
      setError(e);
      if (e instanceof ApiClientError && e.details.length > 0) {
        focusFirstError(e.details[0]?.field);
      }
    } finally {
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

  const titleError = getFieldError('title');
  const slugError = getFieldError('slug');
  const cefrError = getFieldError('cefrLevel');
  const orderError = getFieldError('displayOrder');
  const descError = getFieldError('description');

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) onOpenChange(next);
      }}
    >
      <DialogContent
        className="max-h-[92vh] max-w-2xl overflow-y-auto rounded-2xl border-border/80 bg-surface p-6 sm:p-7 shadow-card"
        onEscapeKeyDown={(e) => {
          if (busy) e.preventDefault();
        }}
        onInteractOutside={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <DialogHeader className="border-b border-border/40 pb-4">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <FolderPlus className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
                  Tạo chủ đề
                </DialogTitle>
                <Badge
                  variant="outline"
                  className="border-amber-300 bg-amber-500/10 text-[11px] font-bold text-amber-700"
                >
                  DRAFT
                </Badge>
              </div>
              <DialogDescription className="mt-1 text-xs text-text-muted">
                Tạo chủ đề từ vựng mới theo chuẩn CEFR để liên kết các nghĩa và bắt đầu bài học.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form
          noValidate
          className="space-y-5 pt-1"
          onSubmit={(e) => {
            e.preventDefault();
            void handleSubmit('stay');
          }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            {/* Tên chủ đề */}
            <div className="space-y-1.5 sm:col-span-1">
              <Label
                htmlFor={`${prefix}-title`}
                className="text-sm font-semibold text-foreground"
              >
                Tên chủ đề <span className="text-error">*</span>
              </Label>
              <Input
                id={`${prefix}-title`}
                name="title"
                value={title}
                maxLength={160}
                disabled={busy}
                required
                aria-invalid={titleError ? true : undefined}
                aria-describedby={
                  titleError
                    ? `${prefix}-title-error`
                    : `${prefix}-title-desc`
                }
                className={inputClass}
                placeholder="VD: Gia đình & Mái ấm, Everyday Objects..."
                onChange={(e) => {
                  const val = e.target.value;
                  setTitle(val);
                  if (autoSlug) {
                    setSlug(generateSlug(val));
                  }
                  setTouched((prev) => ({ ...prev, title: true }));
                }}
              />
              {titleError ? (
                <p
                  id={`${prefix}-title-error`}
                  className="flex items-center gap-1 text-xs font-semibold text-error"
                >
                  <CircleAlert aria-hidden className="size-3 shrink-0" />
                  <span>{titleError}</span>
                </p>
              ) : (
                <p
                  id={`${prefix}-title-desc`}
                  className="text-xs text-text-muted"
                >
                  Tên chủ đề ngắn gọn, rõ ràng, thân thiện với học viên.
                </p>
              )}
            </div>

            {/* Slug */}
            <div className="space-y-1.5 sm:col-span-1">
              <div className="flex items-center justify-between gap-2 min-h-6">
                <Label
                  htmlFor={`${prefix}-slug`}
                  className="text-sm font-semibold text-foreground"
                >
                  Slug <span className="text-error">*</span>
                </Label>
                {autoSlug ? (
                  <span className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                    <Sparkles className="size-3" aria-hidden />
                    Tự động từ tên
                  </span>
                ) : (
                  <button
                    type="button"
                    aria-label="Tự động tạo lại slug từ tên"
                    disabled={busy}
                    onClick={() => {
                      setAutoSlug(true);
                      setSlug(generateSlug(title));
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className="size-3" aria-hidden />
                    <span>Tạo lại từ tên</span>
                  </button>
                )}
              </div>
              <Input
                id={`${prefix}-slug`}
                name="slug"
                value={slug}
                maxLength={120}
                disabled={busy}
                required
                aria-invalid={slugError ? true : undefined}
                aria-describedby={
                  slugError ? `${prefix}-slug-error` : `${prefix}-slug-desc`
                }
                className={inputClass}
                placeholder="VD: gia-dinh-mai-am, everyday-objects"
                onChange={(e) => {
                  setSlug(e.target.value);
                  setAutoSlug(false);
                  setTouched((prev) => ({ ...prev, slug: true }));
                }}
              />
              {slugError ? (
                <p
                  id={`${prefix}-slug-error`}
                  className="flex items-center gap-1 text-xs font-semibold text-error"
                >
                  <CircleAlert aria-hidden className="size-3 shrink-0" />
                  <span>{slugError}</span>
                </p>
              ) : (
                <p
                  id={`${prefix}-slug-desc`}
                  className="text-xs text-text-muted"
                >
                  Định danh URL (chữ thường không dấu, số, gạch nối).
                </p>
              )}
            </div>

            {/* CEFR Level */}
            <div className="space-y-1.5 sm:col-span-1">
              <Label
                htmlFor={`${prefix}-cefrLevel`}
                className="text-sm font-semibold text-foreground"
              >
                CEFR mục tiêu <span className="text-error">*</span>
              </Label>
              <NativeSelect
                id={`${prefix}-cefrLevel`}
                name="cefrLevel"
                value={cefrLevel}
                disabled={busy}
                required
                aria-invalid={cefrError ? true : undefined}
                aria-describedby={
                  cefrError ? `${prefix}-cefr-error` : `${prefix}-cefr-desc`
                }
                className={inputClass}
                onChange={(e) => {
                  setCefrLevel(e.target.value);
                  setTouched((prev) => ({ ...prev, cefrLevel: true }));
                }}
              >
                <option value="">Chọn cấp độ CEFR…</option>
                {CEFR_CODES.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </NativeSelect>
              {cefrError ? (
                <p
                  id={`${prefix}-cefr-error`}
                  className="flex items-center gap-1 text-xs font-semibold text-error"
                >
                  <CircleAlert aria-hidden className="size-3 shrink-0" />
                  <span>{cefrError}</span>
                </p>
              ) : (
                <p
                  id={`${prefix}-cefr-desc`}
                  className="text-xs text-text-muted"
                >
                  Cấp độ CEFR của chủ đề. Mọi nghĩa liên kết phải cùng cấp độ này.
                </p>
              )}
            </div>

            {/* Thứ tự hiển thị */}
            <div className="space-y-1.5 sm:col-span-1">
              <Label
                htmlFor={`${prefix}-displayOrder`}
                className="text-sm font-semibold text-foreground"
              >
                Thứ tự hiển thị
              </Label>
              <Input
                id={`${prefix}-displayOrder`}
                name="displayOrder"
                type="number"
                min={0}
                max={100000}
                value={displayOrder}
                disabled={busy}
                aria-invalid={orderError ? true : undefined}
                aria-describedby={
                  orderError
                    ? `${prefix}-order-error`
                    : `${prefix}-order-desc`
                }
                className={inputClass}
                placeholder="VD: 1, 2, 3..."
                onChange={(e) => {
                  setDisplayOrder(e.target.value);
                  setTouched((prev) => ({ ...prev, displayOrder: true }));
                }}
              />
              {orderError ? (
                <p
                  id={`${prefix}-order-error`}
                  className="flex items-center gap-1 text-xs font-semibold text-error"
                >
                  <CircleAlert aria-hidden className="size-3 shrink-0" />
                  <span>{orderError}</span>
                </p>
              ) : (
                <p
                  id={`${prefix}-order-desc`}
                  className="text-xs text-text-muted"
                >
                  Số nguyên (0–100000) xác định vị trí sắp xếp trong danh mục.
                </p>
              )}
            </div>

            {/* Mô tả */}
            <div className="space-y-1.5 sm:col-span-2">
              <Label
                htmlFor={`${prefix}-description`}
                className="text-sm font-semibold text-foreground"
              >
                Mô tả <span className="text-error">*</span>
              </Label>
              <Textarea
                id={`${prefix}-description`}
                name="description"
                rows={3}
                maxLength={500}
                value={description}
                disabled={busy}
                required
                aria-invalid={descError ? true : undefined}
                aria-describedby={
                  descError ? `${prefix}-desc-error` : `${prefix}-desc-desc`
                }
                className={inputClass}
                placeholder="Mô tả nội dung và mục tiêu từ vựng của chủ đề..."
                onChange={(e) => {
                  setDescription(e.target.value);
                  setTouched((prev) => ({ ...prev, description: true }));
                }}
              />
              {descError ? (
                <p
                  id={`${prefix}-desc-error`}
                  className="flex items-center gap-1 text-xs font-semibold text-error"
                >
                  <CircleAlert aria-hidden className="size-3 shrink-0" />
                  <span>{descError}</span>
                </p>
              ) : (
                <div className="flex items-center justify-between text-xs text-text-muted">
                  <p id={`${prefix}-desc-desc`}>
                    Mô tả hiển thị cho học viên trước khi bắt đầu bài học.
                  </p>
                  <span>{description.length}/500</span>
                </div>
              )}
            </div>
          </div>

          <AdminError error={error} />

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-border/40 pt-4">
            <Button
              type="button"
              className={secondaryButton}
              disabled={busy}
              onClick={() => onOpenChange(false)}
            >
              Hủy
            </Button>
            <Button
              type="button"
              className={`${secondaryButton} gap-1.5`}
              disabled={busy}
              onClick={() => void handleSubmit('stay')}
            >
              {busy && submittingModeRef.current === 'stay' ? (
                <LoaderCircle className="size-4 animate-spin text-primary" />
              ) : (
                <Save aria-hidden className="size-4" />
              )}
              <span>Lưu bản nháp</span>
            </Button>
            <Button
              type="button"
              className={`${primaryButton} gap-1.5`}
              disabled={busy}
              onClick={() => void handleSubmit('edit')}
            >
              {busy && submittingModeRef.current === 'edit' ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : (
                <ArrowRight aria-hidden className="size-4" />
              )}
              <span>Lưu & Mở biên tập</span>
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
