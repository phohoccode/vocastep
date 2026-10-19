'use client';

import { useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { api, ApiClientError } from '@/lib/api-client';
import type { ClassroomTeacherView } from '@/lib/types';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  KeyRound,
  RotateCw,
  PowerOff,
  Copy,
  Check,
  AlertCircle,
  ShieldCheck,
  Clock,
  Info,
} from 'lucide-react';

interface JoinCodePanelProps {
  classroom: ClassroomTeacherView;
  onClassroomUpdate: (classroom: ClassroomTeacherView) => void;
}

export function JoinCodePanel({
  classroom,
  onClassroomUpdate,
}: JoinCodePanelProps) {
  const { session } = useAuth();
  const [newCode, setNewCode] = useState<string | null>(null);
  const [newCodeExpiresAt, setNewCodeExpiresAt] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [disabling, setDisabling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mountTime] = useState(() => Date.now());

  const isArchived = classroom.status === 'ARCHIVED';

  function formatDate(iso: string | null | undefined): string {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      if (!Number.isFinite(d.getTime())) return '—';
      return new Intl.DateTimeFormat('vi-VN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(d);
    } catch {
      return '—';
    }
  }

  const isExpired = Boolean(
    classroom.joinCodeExpiresAt &&
    mountTime > new Date(classroom.joinCodeExpiresAt).getTime(),
  );

  async function handleRotateCode() {
    if (!session || rotating || isArchived) return;
    setRotating(true);
    setError(null);
    setCopied(false);

    try {
      const res = await session.authenticated(async (token) =>
        api.rotateJoinCode(token, classroom.id),
      );
      // Plaintext code is held strictly in component memory state, NEVER in persistent browser storage or query
      setNewCode(res.data.code);
      setNewCodeExpiresAt(res.data.expiresAt);
      onClassroomUpdate({
        ...classroom,
        joinCodeEnabled: true,
        joinCodeExpiresAt: res.data.expiresAt,
        joinCodeRotatedAt: new Date().toISOString(),
      });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message || 'Không thể cấp lại mã tham gia.');
      } else {
        setError('Đã xảy ra lỗi kết nối khi tạo mã tham gia.');
      }
    } finally {
      setRotating(false);
    }
  }

  async function handleDisableCode() {
    if (!session || disabling || isArchived) return;
    setDisabling(true);
    setError(null);

    try {
      const res = await session.authenticated(async (token) =>
        api.disableJoinCode(token, classroom.id),
      );
      setNewCode(null);
      setNewCodeExpiresAt(null);
      onClassroomUpdate(res.data);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message || 'Không thể tắt mã tham gia.');
      } else {
        setError('Đã xảy ra lỗi kết nối khi tắt mã tham gia.');
      }
    } finally {
      setDisabling(false);
    }
  }

  async function handleCopy() {
    if (!newCode) return;
    try {
      await navigator.clipboard.writeText(newCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      setError(
        'Không thể sao chép vào bộ nhớ tạm. Vui lòng tự sao chép thủ công.',
      );
    }
  }

  return (
    <Card className="rounded-2xl border border-border/80 bg-surface shadow-card">
      <CardHeader className="pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-lg font-bold text-foreground">
              <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <KeyRound aria-hidden className="size-4" />
              </span>
              Mã tham gia lớp học
            </CardTitle>
            <CardDescription className="text-xs text-text-muted">
              Cung cấp mã để học viên tự đăng ký tham gia vào lớp học.
            </CardDescription>
          </div>

          <div className="flex items-center gap-2">
            {isArchived ? (
              <Badge
                variant="outline"
                className="border-border bg-muted/40 text-text-muted"
              >
                Lớp đã lưu trữ (Mã đã khóa)
              </Badge>
            ) : classroom.joinCodeEnabled && !isExpired ? (
              <Badge
                variant="outline"
                className="border-success/30 bg-success/10 text-success font-semibold"
              >
                <Check aria-hidden className="mr-1 size-3" />
                Đang bật
              </Badge>
            ) : classroom.joinCodeEnabled && isExpired ? (
              <Badge
                variant="outline"
                className="border-destructive/30 bg-destructive/10 text-destructive font-semibold"
              >
                <Clock aria-hidden className="mr-1 size-3" />
                Đã hết hạn
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className="border-border bg-muted/30 text-text-muted"
              >
                Chưa bật mã
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {error && (
          <Alert variant="destructive">
            <AlertCircle aria-hidden className="size-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {/* Newly Rotated Code Alert (Ephemeral memory display) */}
        {newCode && (
          <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-primary uppercase tracking-wider">
                <ShieldCheck aria-hidden className="size-4" />
                Mã tham gia mới vừa tạo
              </span>
              <span className="text-xs text-text-muted">
                Hạn sử dụng: <strong>{formatDate(newCodeExpiresAt)}</strong> (7
                ngày)
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="flex-1 rounded-lg border border-border bg-background px-3.5 py-2.5 font-mono text-sm sm:text-base font-bold text-primary tracking-widest break-all select-all">
                {newCode}
              </div>
              <Button
                type="button"
                variant={copied ? 'secondary' : 'default'}
                onClick={handleCopy}
                className="shrink-0 gap-1.5 min-w-32"
              >
                {copied ? (
                  <>
                    <Check aria-hidden className="size-4 text-success" />
                    <span>Đã sao chép!</span>
                  </>
                ) : (
                  <>
                    <Copy aria-hidden className="size-4" />
                    <span>Sao chép mã</span>
                  </>
                )}
              </Button>
            </div>

            <p className="text-xs text-text-muted leading-relaxed">
              Hãy sao chép mã và chia sẻ cho học viên ngay bây giờ. Vì lý do bảo
              mật, máy chủ chỉ lưu bản băm mật mã SHA-256; mã này sẽ{' '}
              <strong>không được hiển thị lại</strong> sau khi bạn tải lại
              trang.
            </p>
          </div>
        )}

        {/* Security / Status Explanation Notice */}
        {!newCode && (
          <div className="flex items-start gap-3 rounded-xl border border-border/60 bg-muted/30 p-3.5 text-xs text-text-muted leading-relaxed">
            <Info
              aria-hidden
              className="size-4 shrink-0 mt-0.5 text-text-muted"
            />
            <div>
              {classroom.joinCodeEnabled && !isExpired ? (
                <>
                  Mã tham gia đang được bật và có hiệu lực đến{' '}
                  <strong className="text-foreground">
                    {formatDate(classroom.joinCodeExpiresAt)}
                  </strong>
                  . Máy chủ chỉ lưu trữ mã băm an toàn. Nếu bạn quên mã tham
                  gia, hãy bấm nút <strong>Cấp lại mã mới</strong> bên dưới để
                  tạo mã mới cho học viên.
                </>
              ) : classroom.joinCodeEnabled && isExpired ? (
                <>
                  Mã tham gia đã hết hạn vào{' '}
                  <strong className="text-foreground">
                    {formatDate(classroom.joinCodeExpiresAt)}
                  </strong>
                  . Học viên không thể sử dụng mã cũ để tham gia. Hãy bấm{' '}
                  <strong>Cấp lại mã mới</strong> để tiếp tục nhận học viên.
                </>
              ) : (
                <>
                  Lớp học hiện chưa bật mã tham gia hoặc mã đã bị tắt. Bấm{' '}
                  <strong>Tạo mã tham gia</strong> để tạo mã 32 ký tự có hiệu
                  lực trong 7 ngày.
                </>
              )}
            </div>
          </div>
        )}

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Button
            type="button"
            variant="default"
            onClick={handleRotateCode}
            disabled={rotating || isArchived}
            className="gap-2"
          >
            <RotateCw
              aria-hidden
              className={`size-4 ${rotating ? 'animate-spin' : ''}`}
            />
            <span>
              {rotating
                ? 'Đang tạo mã…'
                : classroom.joinCodeEnabled
                  ? 'Cấp lại mã mới (Rotate Code)'
                  : 'Tạo mã tham gia'}
            </span>
          </Button>

          {classroom.joinCodeEnabled && (
            <Button
              type="button"
              variant="outline"
              onClick={handleDisableCode}
              disabled={disabling || isArchived}
              className="gap-2 border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <PowerOff aria-hidden className="size-4" />
              <span>{disabling ? 'Đang tắt…' : 'Tắt mã tham gia'}</span>
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
