'use client';

import { useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { api, ApiClientError } from '@/lib/api-client';
import type { AttendanceSession } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { AlertCircle, Lock, Loader2 } from 'lucide-react';

interface CloseAttendanceDialogProps {
  sessionData: AttendanceSession;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (updatedSession: AttendanceSession) => void;
}

export function CloseAttendanceDialog({
  sessionData,
  open,
  onOpenChange,
  onSuccess,
}: CloseAttendanceDialogProps) {
  const { session } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleClose() {
    if (busy) return;
    setBusy(true);
    setError(null);

    try {
      const res = await session.authenticated(async (token) =>
        api.closeAttendanceSession(token, sessionData.id),
      );
      onOpenChange(false);
      onSuccess(res.data);
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 409) {
          setError(
            'Không thể đóng buổi điểm danh hoặc buổi điểm danh đã ở trạng thái đóng.',
          );
        } else {
          setError(err.message || 'Không thể đóng buổi điểm danh.');
        }
      } else {
        setError('Lỗi kết nối mạng khi đóng buổi điểm danh.');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl font-bold text-destructive">
            <Lock aria-hidden className="size-5" />
            Đóng buổi điểm danh
          </DialogTitle>
          <DialogDescription className="text-sm text-text-muted leading-relaxed pt-2">
            Bạn có chắc chắn muốn đóng buổi điểm danh{' '}
            <strong className="text-foreground">{sessionData.title}</strong>?
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-xl border border-border/80 bg-muted/30 p-3.5 text-xs text-text-muted leading-relaxed space-y-2">
          <p>
            • Khi đóng, buổi điểm danh sẽ chuyển sang trạng thái{' '}
            <strong className="text-foreground">chỉ đọc (read-only)</strong>{' '}
            vĩnh viễn. Không thể mở lại hoặc sửa đổi sau khi đóng.
          </p>
          <p>• Toàn bộ kết quả đã ghi nhận sẽ được lưu giữ cố định.</p>
          <p>
            • Những học viên <strong>chưa điểm danh sẽ được giữ nguyên</strong>{' '}
            là chưa điểm danh (hệ thống không tự động đánh vắng).
          </p>
        </div>

        {error && (
          <Alert variant="destructive">
            <AlertCircle aria-hidden className="size-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <DialogFooter className="pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            Hủy
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => void handleClose()}
            disabled={busy}
          >
            {busy ? (
              <>
                <Loader2 aria-hidden className="size-4 animate-spin mr-1.5" />
                Đang đóng…
              </>
            ) : (
              'Xác nhận đóng buổi điểm danh'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
