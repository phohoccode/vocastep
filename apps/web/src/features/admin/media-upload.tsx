'use client';

import { useEffect, useId, useRef, useState } from 'react';
import {
  UploadCloud,
  RotateCcw,
  FileAudio,
  FileImage,
  AlertTriangle,
  Info,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { AdminError } from './admin-controls';
import { inputClass, primaryButton, secondaryButton } from '@/components/ui';
import {
  fileChecksum,
  putFile,
  uploadApi,
  type UploadLimits,
  type UploadTicket,
} from '@/lib/media-upload';
import { ApiClientError } from '@/lib/api-client';
import type { AdminInput } from '@/lib/admin-api';
import type { AdminMedia } from '@/lib/admin-types';

function resolveMime(f: File, isImage: boolean): string {
  if (f.type) {
    if (f.type === 'audio/x-m4a' || f.type === 'audio/m4a') return 'audio/mp4';
    return f.type;
  }
  if (isImage) {
    if (/\.png$/i.test(f.name)) return 'image/png';
    if (/\.jpe?g$/i.test(f.name)) return 'image/jpeg';
    if (/\.webp$/i.test(f.name)) return 'image/webp';
    return 'image/png';
  }
  if (/\.m4a$/i.test(f.name)) return 'audio/mp4';
  if (/\.mp3$/i.test(f.name)) return 'audio/mpeg';
  if (/\.wav$/i.test(f.name)) return 'audio/wav';
  if (/\.ogg$/i.test(f.name)) return 'audio/ogg';
  return 'audio/mpeg';
}

export function MediaUpload({
  onUploaded,
  onSuccess,
  onBusyChange,
  restrictType,
  title,
  description,
  autoOpen = false,
  contextHeadword,
}: {
  onUploaded?: () => void;
  onSuccess?: (media: AdminMedia) => void;
  onBusyChange?: (busy: boolean) => void;
  restrictType?: 'IMAGE' | 'AUDIO';
  title?: string;
  description?: string;
  autoOpen?: boolean;
  contextHeadword?: string;
}) {
  const { session } = useAuth();
  const prefix = useId();
  const [limits, setLimits] = useState<UploadLimits>();
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('');
  const [error, setError] = useState<unknown>();
  const [success, setSuccess] = useState(false);
  const [recovery, setRecovery] =
    useState<{ id: string; expiresAt: string; cancelled: boolean }[]>();
  const [ticket, setTicket] = useState<UploadTicket>();
  const [hasAttempt, setHasAttempt] = useState(false);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [audioDecodeError, setAudioDecodeError] = useState(false);
  const attempt = useRef<
    { input: AdminInput; ticket?: UploadTicket; uploaded: boolean } | undefined
  >(undefined);
  const lock = useRef(false);
  const abort = useRef<AbortController | undefined>(undefined);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => () => abort.current?.abort(), []);

  useEffect(() => {
    if (!file) {
      setAudioPreviewUrl(null);
      setAudioDecodeError(false);
      return;
    }
    const isAudio =
      file.type.startsWith('audio/') ||
      /\.(m4a|mp3|wav|ogg)$/i.test(file.name);
    if (isAudio) {
      const url = URL.createObjectURL(file);
      setAudioPreviewUrl(url);
      setAudioDecodeError(false);
      return () => {
        URL.revokeObjectURL(url);
      };
    } else {
      setAudioPreviewUrl(null);
      setAudioDecodeError(false);
    }
  }, [file]);

  useEffect(() => {
    if (autoOpen && !limits) {
      void operation(async () => {
        setLimits((await session.authenticated(uploadApi.limits)).data);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpen, limits, session]);

  async function operation(run: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    onBusyChange?.(true);
    setError(undefined);
    try {
      await run();
    } catch (e) {
      if (
        e instanceof ApiClientError &&
        e.code === 'STORAGE_UPLOAD_ABORTED'
      ) {
        setStatus('Đã hủy thao tác tải tệp.');
      } else {
        setError(e);
      }
    } finally {
      lock.current = false;
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  function select(value: File | undefined) {
    setSuccess(false);
    setError(undefined);
    setStatus('');
    setProgress(0);
    if (value && limits) {
      const isM4A =
        value.type === 'audio/mp4' ||
        value.type === 'audio/x-m4a' ||
        value.type === 'audio/m4a' ||
        /\.m4a$/i.test(value.name);
      const isAudio =
        limits.audioTypes.includes(value.type) ||
        isM4A ||
        /\.(mp3|wav|ogg)$/i.test(value.name);
      const isImage =
        limits.imageTypes.includes(value.type) ||
        /\.(png|jpe?g|webp)$/i.test(value.name);

      if (restrictType === 'IMAGE') {
        if (!isImage || !value.size || value.size > limits.imageBytes) {
          setFile(undefined);
          setError(
            new Error(
              'Tệp rỗng, không đúng định dạng ảnh hoặc vượt dung lượng cho phép.',
            ),
          );
          return;
        }
      } else if (restrictType === 'AUDIO') {
        if (!isAudio || !value.size || value.size > limits.audioBytes) {
          setFile(undefined);
          setError(
            new Error(
              'Tệp rỗng, không đúng định dạng âm thanh hoặc vượt dung lượng cho phép.',
            ),
          );
          return;
        }
      } else {
        if (
          (!isImage && !isAudio) ||
          !value.size ||
          value.size > (isImage ? limits.imageBytes : limits.audioBytes)
        ) {
          setFile(undefined);
          setError(
            new Error('Tệp rỗng, không đúng loại hoặc vượt dung lượng cho phép.'),
          );
          return;
        }
      }
    }
    setFile(value);
  }

  async function upload(form: HTMLFormElement) {
    if (!file || !limits) return;
    await operation(async () => {
      setSuccess(false);
      if (!attempt.current) {
        const data = new FormData(form);
        const input: AdminInput = {};
        for (const [key, value] of data)
          if (typeof value === 'string' && value.trim())
            input[key] = value.trim();
        setStatus('Đang tính checksum…');
        const isImage =
          restrictType === 'IMAGE' ||
          limits.imageTypes.includes(file.type) ||
          /\.(png|jpe?g|webp)$/i.test(file.name);
        const resolvedMime = resolveMime(file, isImage);

        attempt.current = {
          input: {
            ...input,
            requestId: crypto.randomUUID(),
            filename: file.name,
            type: isImage ? 'IMAGE' : 'AUDIO',
            mimeType: resolvedMime,
            byteSize: file.size,
            sha256: await fileChecksum(file),
          },
          uploaded: false,
        };
        setHasAttempt(true);
      }
      const current = attempt.current;
      if (!current.ticket) {
        setStatus('Đang xin quyền tải tệp…');
        current.ticket = (
          await session.authenticated((t) => uploadApi.create(t, current.input))
        ).data;
        setTicket(current.ticket);
      }
      if (
        !current.uploaded &&
        Date.parse(current.ticket.expiresAt) <= Date.now()
      )
        throw new Error(
          'Phiên upload đã hết hạn. Hủy phiên này rồi chọn lại tệp.',
        );
      if (!current.uploaded) {
        setStatus('Đang tải tệp…');
        setProgress(0);
        abort.current = new AbortController();
        await putFile(current.ticket, file, setProgress, abort.current.signal);
        current.uploaded = true;
      }
      setStatus('Đang xác minh tệp trên máy chủ…');
      const finalized = await session.authenticated((t) =>
        uploadApi.finalize(t, current.ticket!.id),
      );
      setStatus(
        finalized.data.status === 'DRAFT'
          ? 'Đã tải lên · DRAFT / chờ duyệt. Tệp chưa được duyệt hoặc xuất bản.'
          : `Đã khôi phục kết quả upload · ${finalized.data.status}. Trạng thái từ máy chủ; hãy kiểm tra thẻ media.`,
      );
      setSuccess(true);
      setProgress(100);
      attempt.current = undefined;
      setHasAttempt(false);
      setTicket(undefined);
      setFile(undefined);
      if (fileInput.current) fileInput.current.value = '';
      onUploaded?.();
      onSuccess?.(finalized.data);
    });
  }

  return (
    <Card asChild>
      <section
        aria-label="Tải tệp media"
        className="min-w-0 space-y-5 rounded-2xl border border-border/80 bg-surface p-6 sm:p-7 shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 pb-4">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-foreground">
              {title ?? 'Tải tệp ảnh / âm thanh'}
            </h2>
            <p className="text-sm text-text-muted mt-1 leading-relaxed">
              {description ??
                'Upload chỉ tạo bản nháp. Quản trị viên vẫn phải kiểm tra nội dung và quyền sử dụng trước khi duyệt.'}
            </p>
          </div>
        </div>

        {!limits ? (
          <Button
            disabled={busy}
            className={`${primaryButton} gap-2`}
            onClick={() =>
              operation(async () => {
                setLimits((await session.authenticated(uploadApi.limits)).data);
              })
            }
          >
            <UploadCloud aria-hidden className="size-4" />
            <span>Mở tải tệp</span>
          </Button>
        ) : (
          <>
            {/* PlayPhrase Reference Suggestion (for audio upload) */}
            {(restrictType === 'AUDIO' ||
              (file &&
                !file.type.startsWith('image/') &&
                !/\.(png|jpe?g|webp)$/i.test(file.name) &&
                (file.type.startsWith('audio/') ||
                  /\.(m4a|mp3|wav|ogg)$/i.test(file.name)))) && (
              <div
                role="region"
                aria-label="Gợi ý tìm audio PlayPhrase"
                className="rounded-xl border border-sky-200/80 bg-sky-50/70 dark:border-sky-800/40 dark:bg-sky-950/20 p-3 sm:p-3.5 text-xs text-sky-900 dark:text-sky-200 space-y-1.5"
              >
                <div className="flex items-start gap-2.5">
                  <Info
                    aria-hidden
                    className="size-4 shrink-0 text-sky-600 dark:text-sky-400 mt-0.5"
                  />
                  <div className="space-y-1 leading-relaxed">
                    <p>
                      <strong className="font-semibold text-foreground">
                        Gợi ý tìm audio:
                      </strong>{' '}
                      Bạn có thể tham khảo các đoạn thoại/phát âm tại{' '}
                      <a
                        href="https://www.playphrase.me/"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-primary underline underline-offset-2 hover:text-primary-focus focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
                      >
                        PlayPhrase
                      </a>{' '}
                      để tìm nội dung phù hợp với từ đang biên tập
                      {contextHeadword ? (
                        <>
                          {' '}(từ gợi ý:{' '}
                          <span className="font-semibold text-foreground">
                            &ldquo;{contextHeadword}&rdquo;
                          </span>)
                        </>
                      ) : null}
                      .{' '}
                      <span className="text-text-muted">
                        Chỉ tải lên audio mà bạn có quyền sử dụng và phân phối lại; việc nghe/tìm thấy trên PlayPhrase không đồng nghĩa bạn được phép sao chép, tải xuống hoặc sử dụng trong VocaStep.
                      </span>
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="rounded-xl border border-border/50 bg-muted/30 p-3.5">
              <p
                id={`${prefix}-limits`}
                className="text-xs text-text-muted leading-relaxed"
              >
                <strong className="text-foreground">Định dạng hỗ trợ:</strong>{' '}
                {restrictType === 'IMAGE'
                  ? `PNG, JPEG, WebP (tối đa ${(limits.imageBytes / 1048576).toFixed(1)} MiB)`
                  : restrictType === 'AUDIO'
                    ? `MP3, WAV, OGG, M4A (tối đa ${(limits.audioBytes / 1048576).toFixed(1)} MiB)`
                    : `PNG, JPEG, WebP (tối đa ${(limits.imageBytes / 1048576).toFixed(1)} MiB) · MP3, WAV, OGG, M4A (tối đa ${(limits.audioBytes / 1048576).toFixed(1)} MiB)`}
                .
              </p>
            </div>

            <form
              aria-label="Upload media"
              className="space-y-5"
              onSubmit={(e) => {
                e.preventDefault();
                e.stopPropagation();
                void upload(e.currentTarget);
              }}
            >
              <fieldset
                disabled={busy || hasAttempt}
                className="min-w-0 space-y-4"
              >
                <div className="space-y-1.5">
                  <Label
                    htmlFor={`${prefix}-file`}
                    className="text-sm font-semibold text-foreground"
                  >
                    {restrictType === 'IMAGE'
                      ? 'Tệp ảnh bìa / minh họa'
                      : restrictType === 'AUDIO'
                        ? 'Tệp âm thanh'
                        : 'Tệp ảnh hoặc âm thanh'}
                  </Label>
                  <Input
                    ref={fileInput}
                    id={`${prefix}-file`}
                    type="file"
                    className={`${inputClass} file:mr-4 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-primary/10 file:text-primary hover:file:bg-primary/20`}
                    accept={
                      restrictType === 'IMAGE'
                        ? `${limits.imageTypes.join(',')},.png,.jpg,.jpeg,.webp`
                        : restrictType === 'AUDIO'
                          ? `${limits.audioTypes.join(',')},.m4a,audio/mp4,audio/x-m4a,.mp3,.wav,.ogg`
                          : [
                              ...limits.imageTypes,
                              ...limits.audioTypes,
                              '.png,.jpg,.jpeg,.webp,.m4a,audio/mp4,audio/x-m4a,.mp3,.wav,.ogg',
                            ].join(',')
                    }
                    required={!file}
                    aria-describedby={`${prefix}-limits ${prefix}-feedback`}
                    aria-invalid={!!error}
                    onChange={(e) => select(e.target.files?.[0])}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {(
                    [
                      {
                        name: 'source',
                        label:
                          restrictType === 'AUDIO' ||
                          (file && !file.type.startsWith('image/'))
                            ? 'Nguồn audio'
                            : restrictType === 'IMAGE'
                              ? 'Nguồn ảnh'
                              : 'Nguồn',
                        max: 255,
                        required: true,
                        placeholder:
                          restrictType === 'AUDIO' ||
                          (file && !file.type.startsWith('image/'))
                            ? 'VD: Cambridge Dictionary, Forvo, Tự thu âm, Wikimedia...'
                            : 'VD: Unsplash, Cambridge Dictionary, Tự sản xuất...',
                        helperText:
                          restrictType === 'AUDIO' ||
                          (file && !file.type.startsWith('image/'))
                            ? 'Đường dẫn trang gốc hoặc tên nguồn ghi nhận quyền sử dụng.'
                            : 'Nguồn cung cấp hình ảnh hoặc âm thanh.',
                      },
                      {
                        name: 'attribution',
                        label: 'Tác giả / Ghi công',
                        max: 500,
                        required: true,
                        placeholder:
                          restrictType === 'AUDIO' ||
                          (file && !file.type.startsWith('image/'))
                            ? 'VD: Cambridge University Press, John Doe, Voice Actor...'
                            : 'VD: Photo by John Doe on Unsplash...',
                        helperText:
                          restrictType === 'AUDIO' ||
                          (file && !file.type.startsWith('image/'))
                            ? 'Tên người đọc, tác giả hoặc tổ chức giữ bản quyền theo giấy phép.'
                            : 'Tên tác giả hoặc tổ chức giữ bản quyền theo giấy phép.',
                      },
                      {
                        name: 'license',
                        label: 'Giấy phép / quyền sử dụng',
                        max: 120,
                        required: true,
                        placeholder:
                          'VD: CC0, CC-BY 4.0, Editorial License, Tự sở hữu...',
                        helperText:
                          'Căn cứ pháp lý cho phép sử dụng trong nền tảng học tập.',
                      },
                      {
                        name: 'altText',
                        label:
                          restrictType === 'AUDIO' ||
                          (file && !file.type.startsWith('image/'))
                            ? 'Mô tả audio (tùy chọn)'
                            : 'Mô tả ảnh',
                        max: 255,
                        required:
                          restrictType === 'IMAGE' ||
                          (file?.type.startsWith('image/') ?? false),
                        placeholder:
                          restrictType === 'AUDIO' ||
                          (file && !file.type.startsWith('image/'))
                            ? contextHeadword
                              ? `VD: Phát âm chuẩn từ "${contextHeadword}"...`
                              : 'VD: Phát âm chuẩn từ vựng, ngữ điệu tự nhiên...'
                            : 'VD: Quả táo đỏ tươi trên nền trắng...',
                        helperText:
                          restrictType === 'AUDIO' ||
                          (file && !file.type.startsWith('image/'))
                            ? 'Mô tả ngữ cảnh hoặc nội dung đoạn âm thanh (nếu cần).'
                            : 'Mô tả chi tiết nội dung bức ảnh cho người khiếm thị.',
                      },
                      ...(restrictType === 'IMAGE'
                        ? []
                        : [
                            {
                              name: 'locale',
                              label: 'Ngôn ngữ audio (tùy chọn)',
                              max: 20,
                              required: false,
                              placeholder: 'VD: en-US, en-GB...',
                              helperText:
                                'Mã ngôn ngữ và vùng phát âm (VD: en-US, en-GB).',
                            },
                            {
                              name: 'accent',
                              label: 'Giọng đọc audio (tùy chọn)',
                              max: 60,
                              required: false,
                              placeholder: 'VD: American, British...',
                              helperText:
                                'Mô tả đặc trưng ngữ điệu / giọng đọc.',
                            },
                          ]),
                    ] as const
                  ).map((field) => (
                    <div key={field.name} className="min-w-0 space-y-1.5">
                      <Label
                        htmlFor={`${prefix}-${field.name}`}
                        className="text-sm font-semibold text-foreground"
                      >
                        {field.label}
                        {field.required ? ' *' : ''}
                      </Label>
                      <Input
                        id={`${prefix}-${field.name}`}
                        name={field.name}
                        required={field.required}
                        maxLength={field.max}
                        placeholder={field.placeholder}
                        className={inputClass}
                        aria-describedby={`${prefix}-${field.name}-desc`}
                      />
                      <p
                        id={`${prefix}-${field.name}-desc`}
                        className="text-[11px] text-text-muted leading-tight"
                      >
                        {field.helperText}
                      </p>
                    </div>
                  ))}
                </div>
              </fieldset>

              {file && (
                <div className="space-y-2.5 rounded-xl border border-primary/20 bg-primary-soft/30 p-3 sm:p-4 text-xs">
                  <div className="flex items-center gap-2 font-medium text-primary">
                    {file.type.startsWith('image/') ||
                    /\.(png|jpe?g|webp)$/i.test(file.name) ? (
                      <FileImage aria-hidden className="size-4 shrink-0" />
                    ) : (
                      <FileAudio aria-hidden className="size-4 shrink-0" />
                    )}
                    <span className="break-all text-foreground">
                      Đã chọn:{' '}
                      <strong className="font-semibold text-primary">
                        {file.name}
                      </strong>{' '}
                      ·{' '}
                      <span className="text-text-muted">
                        {file.type ||
                          resolveMime(file, restrictType === 'IMAGE')}{' '}
                        · {(file.size / 1024).toFixed(1)} KB (
                        {file.size.toLocaleString('vi-VN')} bytes)
                      </span>
                    </span>
                  </div>

                  {audioPreviewUrl && (
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center gap-2">
                        <audio
                          controls
                          preload="metadata"
                          src={audioPreviewUrl}
                          className="w-full h-9 rounded"
                          onError={() => {
                            setAudioDecodeError(true);
                          }}
                          onLoadedData={() => {
                            setAudioDecodeError(false);
                          }}
                        >
                          Trình duyệt của bạn không hỗ trợ thẻ audio.
                        </audio>
                      </div>

                      {audioDecodeError && (
                        <div
                          role="status"
                          className="flex items-start gap-2 rounded-lg border border-amber-300/80 bg-amber-500/10 p-2.5 text-xs text-amber-900 dark:text-amber-200"
                        >
                          <AlertTriangle className="size-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                          <div className="space-y-0.5 leading-relaxed">
                            <p className="font-semibold">
                              Trình duyệt không phát được định dạng/codec này.
                            </p>
                            <p className="text-[11px] text-text-muted">
                              File .m4a có thể chứa codec không được trình duyệt này giải mã trực tiếp (hoặc môi trường thiếu media codec). Bạn vẫn có thể thử tải lên nếu máy chủ hỗ trợ, hoặc chuyển đổi file sang định dạng MP3 / WAV tiêu chuẩn để đảm bảo khả năng tương thích cao nhất.
                            </p>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-3 pt-2">
                <Button
                  disabled={busy || !file}
                  type="submit"
                  className={`${primaryButton} gap-2`}
                >
                  <UploadCloud aria-hidden className="size-4" />
                  <span>
                    {error && hasAttempt
                      ? 'Thử lại an toàn'
                      : 'Tải lên & xác minh'}
                  </span>
                </Button>
                {(ticket || hasAttempt) && (
                  <Button
                    variant="outline"
                    disabled={busy}
                    type="button"
                    className={secondaryButton}
                    onClick={() =>
                      operation(async () => {
                        abort.current?.abort();
                        if (ticket)
                          await session.authenticated((t) =>
                            uploadApi.cancel(t, ticket.id),
                          );
                        attempt.current = undefined;
                        setHasAttempt(false);
                        setTicket(undefined);
                        setStatus('Đã hủy phiên upload. Có thể chọn lại tệp.');
                      })
                    }
                  >
                    Hủy phiên / chọn lại
                  </Button>
                )}
              </div>
            </form>
            {busy && (
              <div className="space-y-1.5 pt-2">
                <div className="flex justify-between text-xs text-text-muted">
                  <span>Tiến độ tải lên</span>
                  <span>{progress}%</span>
                </div>
                <Progress
                  value={progress}
                  aria-label="Tiến độ upload"
                  className="h-2"
                />
              </div>
            )}
          </>
        )}

        <div id={`${prefix}-feedback`} aria-live="polite" className="space-y-2">
          {status && (
            <p
              role="status"
              className={`text-sm ${success ? 'font-bold text-success' : 'text-text-muted'}`}
            >
              {status}
            </p>
          )}
          {error ? (
            <div className="space-y-2">
              <p role="alert" className="text-sm font-semibold text-error">
                {error instanceof Error
                  ? error.message
                  : 'Không hoàn tất được upload. Hãy thử lại hoặc hủy phiên.'}
              </p>
              {error instanceof ApiClientError && error.status === 0 && (
                <div className="rounded-xl border border-amber-300/60 bg-amber-500/10 p-3 text-xs text-amber-900 space-y-1">
                  <p className="font-semibold">Lưu ý kiểm tra kết nối & CORS:</p>
                  <p className="leading-relaxed">
                    Yêu cầu tải lên trực tiếp tới bộ lưu trữ (R2/S3) bị chặn bởi trình duyệt (thường do chính sách CORS của bucket lưu trữ chưa cho phép Origin <code>{typeof window !== 'undefined' ? window.location.origin : ''}</code>). Vui lòng kiểm tra lại cấu hình CORS trên Cloudflare R2 hoặc liên hệ quản trị viên.
                  </p>
                </div>
              )}
              <AdminError error={error} />
            </div>
          ) : null}
        </div>

        <div className="border-t border-border/50 pt-4">
          <Button
            variant="outline"
            disabled={busy}
            className={`${secondaryButton} gap-2 text-xs`}
            onClick={() =>
              operation(async () => {
                setRecovery(
                  (await session.authenticated(uploadApi.outstanding)).data,
                );
              })
            }
          >
            <RotateCcw aria-hidden className="size-3.5" />
            <span>Tìm phiên upload cần dọn</span>
          </Button>
        </div>

        {recovery && (
          <div className="space-y-3 rounded-xl border border-border/60 bg-muted/20 p-4">
            <p className="text-xs text-text-muted leading-relaxed">
              Chỉ hủy tệp tạm thuộc tài khoản hiện tại. Với URL PUT còn hiệu
              lực, có thể cần dọn lại sau khi hết hạn.
            </p>
            {recovery.length === 0 ? (
              <p className="text-xs font-medium text-text-muted">
                Không có phiên cần dọn.
              </p>
            ) : (
              recovery.map((i) => (
                <div
                  key={i.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/40 bg-surface p-3 text-xs"
                >
                  <span className="break-all font-mono text-text-muted">
                    {i.id} · {i.cancelled ? 'Đã hủy' : 'Chưa hoàn tất'} · hết
                    hạn {new Date(i.expiresAt).toLocaleString('vi-VN')}
                  </span>
                  <Button
                    disabled={busy}
                    variant="outline"
                    className={`${secondaryButton} text-xs h-8 min-h-8`}
                    onClick={() =>
                      operation(async () => {
                        await session.authenticated((t) =>
                          uploadApi.cancel(t, i.id),
                        );
                        setRecovery((items) =>
                          items?.filter((x) => x.id !== i.id),
                        );
                      })
                    }
                  >
                    Dọn phiên {i.id}
                  </Button>
                </div>
              ))
            )}
          </div>
        )}
      </section>
    </Card>
  );
}
