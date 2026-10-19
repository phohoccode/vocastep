'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { UploadCloud, RotateCcw } from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { AdminError } from './admin-controls';
import {
  fileChecksum,
  putFile,
  uploadApi,
  type UploadLimits,
  type UploadTicket,
} from '@/lib/media-upload';
import type { AdminInput } from '@/lib/admin-api';

export function MediaUpload({ onUploaded }: { onUploaded: () => void }) {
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
  const attempt = useRef<
    { input: AdminInput; ticket?: UploadTicket; uploaded: boolean } | undefined
  >(undefined);
  const lock = useRef(false);
  const abort = useRef<AbortController | undefined>(undefined);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => () => abort.current?.abort(), []);
  async function operation(run: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(undefined);
    try {
      await run();
    } catch (e) {
      setError(e);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function select(value: File | undefined) {
    setSuccess(false);
    setError(undefined);
    setStatus('');
    setProgress(0);
    if (value && limits) {
      const image = limits.imageTypes.includes(value.type),
        audio = limits.audioTypes.includes(value.type);
      if (
        (!image && !audio) ||
        !value.size ||
        value.size > (image ? limits.imageBytes : limits.audioBytes)
      ) {
        setFile(undefined);
        setError(
          new Error('Tệp rỗng, không đúng loại hoặc vượt dung lượng cho phép.'),
        );
        return;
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
        attempt.current = {
          input: {
            ...input,
            requestId: crypto.randomUUID(),
            filename: file.name,
            type: limits.imageTypes.includes(file.type) ? 'IMAGE' : 'AUDIO',
            mimeType: file.type,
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
      onUploaded();
    });
  }
  return (
    <Card asChild>
      <section
        aria-label="Tải tệp media"
        className="min-w-0 space-y-4 p-4 sm:p-6"
      >
        <h2 className="text-xl font-semibold">Tải tệp ảnh / âm thanh</h2>
        <p>
          Upload chỉ tạo bản nháp. Quản trị viên vẫn phải kiểm tra nội dung và
          quyền sử dụng trước khi duyệt.
        </p>
        {!limits ? (
          <Button
            disabled={busy}
            onClick={() =>
              operation(async () => {
                setLimits((await session.authenticated(uploadApi.limits)).data);
              })
            }
          >
            <UploadCloud aria-hidden />
            Mở tải tệp
          </Button>
        ) : (
          <>
            <p id={`${prefix}-limits`} className="text-sm text-text-muted">
              {limits.imageTypes.join(', ')}: tối đa{' '}
              {(limits.imageBytes / 1048576).toFixed(1)} MiB.{' '}
              {limits.audioTypes.join(', ')}: tối đa{' '}
              {(limits.audioBytes / 1048576).toFixed(1)} MiB.
            </p>
            <form
              aria-label="Upload media"
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                void upload(e.currentTarget);
              }}
            >
              <fieldset
                disabled={busy || hasAttempt}
                className="min-w-0 space-y-4"
              >
                <Label htmlFor={`${prefix}-file`}>Tệp ảnh hoặc âm thanh</Label>
                <Input
                  ref={fileInput}
                  id={`${prefix}-file`}
                  type="file"
                  accept={[...limits.imageTypes, ...limits.audioTypes].join(
                    ',',
                  )}
                  required={!file}
                  aria-describedby={`${prefix}-limits ${prefix}-feedback`}
                  aria-invalid={!!error}
                  onChange={(e) => select(e.target.files?.[0])}
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  {(
                    [
                      {
                        name: 'source',
                        label: 'Nguồn',
                        max: 255,
                        required: true,
                      },
                      {
                        name: 'attribution',
                        label: 'Ghi công',
                        max: 500,
                        required: true,
                      },
                      {
                        name: 'license',
                        label: 'Giấy phép / quyền sử dụng',
                        max: 120,
                        required: true,
                      },
                      {
                        name: 'altText',
                        label: 'Mô tả ảnh',
                        max: 255,
                        required: file?.type.startsWith('image/'),
                      },
                      {
                        name: 'locale',
                        label: 'Ngôn ngữ audio',
                        max: 20,
                        required: file?.type.startsWith('audio/'),
                      },
                      {
                        name: 'accent',
                        label: 'Giọng đọc audio',
                        max: 60,
                        required: file?.type.startsWith('audio/'),
                      },
                    ] as const
                  ).map((field) => (
                    <div key={field.name} className="min-w-0 space-y-2">
                      <Label htmlFor={`${prefix}-${field.name}`}>
                        {field.label}
                        {field.required ? ' *' : ''}
                      </Label>
                      <Input
                        id={`${prefix}-${field.name}`}
                        name={field.name}
                        required={field.required}
                        maxLength={field.max}
                      />
                    </div>
                  ))}
                </div>
              </fieldset>
              {file && (
                <p className="break-all">
                  Đã chọn: {file.name} · {file.size} bytes
                </p>
              )}
              <div className="flex flex-wrap gap-3">
                <Button disabled={busy || !file} type="submit">
                  <UploadCloud aria-hidden />
                  {error && hasAttempt
                    ? 'Thử lại an toàn'
                    : 'Tải lên & xác minh'}
                </Button>
                {(ticket || hasAttempt) && (
                  <Button
                    variant="outline"
                    disabled={busy}
                    type="button"
                    onClick={() =>
                      operation(async () => {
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
            {busy && <Progress value={progress} aria-label="Tiến độ upload" />}
          </>
        )}
        <div id={`${prefix}-feedback`} aria-live="polite">
          {status && (
            <p role="status" className={success ? 'font-semibold' : ''}>
              {status}
            </p>
          )}
          {error ? (
            <>
              <p role="alert">
                {error instanceof Error
                  ? error.message
                  : 'Không hoàn tất được upload. Hãy thử lại hoặc hủy phiên.'}
              </p>
              <AdminError error={error} />
            </>
          ) : null}
        </div>
        <Button
          variant="outline"
          disabled={busy}
          onClick={() =>
            operation(async () => {
              setRecovery(
                (await session.authenticated(uploadApi.outstanding)).data,
              );
            })
          }
        >
          <RotateCcw aria-hidden />
          Tìm phiên upload cần dọn
        </Button>
        {recovery && (
          <div className="space-y-3">
            <p>
              Chỉ hủy tệp tạm thuộc tài khoản hiện tại. Với URL PUT còn hiệu
              lực, có thể cần dọn lại sau khi hết hạn.
            </p>
            {recovery.length === 0 ? (
              <p>Không có phiên cần dọn.</p>
            ) : (
              recovery.map((i) => (
                <div key={i.id} className="flex flex-wrap items-center gap-3">
                  <span className="break-all">
                    {i.id} · {i.cancelled ? 'Đã hủy' : 'Chưa hoàn tất'} · hết
                    hạn {new Date(i.expiresAt).toLocaleString('vi-VN')}
                  </span>
                  <Button
                    disabled={busy}
                    variant="outline"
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
