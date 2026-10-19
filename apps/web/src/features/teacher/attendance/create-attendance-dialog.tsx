'use client';

import { useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { api, ApiClientError } from '@/lib/api-client';
import type { AttendanceSession } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { AlertCircle, CalendarPlus, Loader2 } from 'lucide-react';

interface CreateAttendanceDialogProps {
  classroomId: string;
  classroomName?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (session: AttendanceSession) => void;
}

function getDefaultLocalDateTime(): string {
  const now = new Date();
  now.setMinutes(Math.ceil(now.getMinutes() / 5) * 5, 0, 0);
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function CreateAttendanceDialog({
  classroomId,
  classroomName,
  open,
  onOpenChange,
  onSuccess,
}: CreateAttendanceDialogProps) {
  const { session } = useAuth();
  const [title, setTitle] = useState('');
  const [startsAtLocal, setStartsAtLocal] = useState(getDefaultLocalDateTime);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function resetForm() {
    setTitle('');
    setStartsAtLocal(getDefaultLocalDateTime());
    setError(null);
  }

  function handleOpenChange(next: boolean) {
    if (!next) {
      resetForm();
    }
    onOpenChange(next);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedTitle = title.trim();

    if (!trimmedTitle) {
      setError('Vui lòng nhập tiêu đề buổi điểm danh.');
      return;
    }
    if (trimmedTitle.length > 160) {
      setError('Tiêu đề không được vượt quá 160 ký tự.');
      return;
    }

    if (!startsAtLocal) {
      setError('Vui lòng chọn thời gian bắt đầu.');
      return;
    }

    const dateObj = new Date(startsAtLocal);
    if (!Number.isFinite(dateObj.getTime())) {
      setError('Thời gian bắt đầu không hợp lệ.');
      return;
    }

    const isoUtc = dateObj.toISOString();

    setBusy(true);
    setError(null);

    try {
      const res = await session.authenticated(async (token) =>
        api.createAttendanceSession(token, classroomId, {
          title: trimmedTitle,
          startsAt: isoUtc,
        }),
      );

      resetForm();
      onOpenChange(false);
      onSuccess(res.data);
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 409) {
          setError(
            'Đã có buổi điểm danh khác tại thời điểm này trong lớp học. Vui lòng chọn thời gian khác.',
          );
        } else if (err.status === 404) {
          setError('Không tìm thấy lớp học hoặc bạn không sở hữu lớp học này.');
        } else {
          setError(err.message || 'Không thể tạo buổi điểm danh.');
        }
      } else {
        setError('Lỗi kết nối mạng khi tạo buổi điểm danh.');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold text-foreground">
              <CalendarPlus aria-hidden className="size-5 text-primary" />
              Tạo buổi điểm danh
            </DialogTitle>
            <DialogDescription className="text-sm text-text-muted">
              {classroomName
                ? `Tạo buổi điểm danh mới cho lớp ${classroomName}.`
                : 'Tạo buổi điểm danh mới cho lớp học.'}
            </DialogDescription>
          </DialogHeader>

          {error && (
            <Alert variant="destructive">
              <AlertCircle aria-hidden className="size-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label
                htmlFor="attendance-title"
                className="text-xs font-semibold"
              >
                Tiêu đề buổi học / điểm danh{' '}
                <span className="text-destructive">*</span>
              </Label>
              <Input
                id="attendance-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="VD: Buổi học từ vựng sáng thứ Hai"
                maxLength={160}
                disabled={busy}
                required
              />
              <p className="text-[11px] text-text-muted">
                Tối đa 160 ký tự. Tên giúp học viên và giáo viên dễ nhận biết
                buổi học.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="attendance-starts-at"
                className="text-xs font-semibold"
              >
                Thời gian diễn ra buổi học{' '}
                <span className="text-destructive">*</span>
              </Label>
              <Input
                id="attendance-starts-at"
                type="datetime-local"
                value={startsAtLocal}
                onChange={(e) => setStartsAtLocal(e.target.value)}
                disabled={busy}
                required
              />
              <p className="text-[11px] text-text-muted">
                Thời gian hiển thị theo múi giờ trên thiết bị của bạn và được
                lưu trữ chính xác theo chuẩn UTC.
              </p>
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={busy}
            >
              Hủy
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? (
                <>
                  <Loader2 aria-hidden className="size-4 animate-spin mr-1.5" />
                  Đang tạo…
                </>
              ) : (
                'Tạo buổi điểm danh'
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
