'use client';

import { useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { api, ApiClientError } from '@/lib/api-client';
import type { StudentClassroomMembership } from '@/lib/types';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { KeyRound, AlertCircle } from 'lucide-react';

interface JoinClassroomDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (membership: StudentClassroomMembership) => void;
}

export function JoinClassroomDialog({
  open,
  onOpenChange,
  onSuccess,
}: JoinClassroomDialogProps) {
  const { session } = useAuth();
  const [code, setCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function resetForm() {
    setCode('');
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!session || submitting) return;

    const trimmed = code.trim().toLowerCase();
    if (!trimmed) {
      setError('Vui lòng nhập mã tham gia lớp học.');
      return;
    }

    if (!/^[a-f0-9]{32}$/.test(trimmed)) {
      setError(
        'Mã tham gia không hợp lệ. Mã phải bao gồm đúng 32 ký tự hệ thập lục phân (0-9, a-f).',
      );
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const res = await session.authenticated(async (token) =>
        api.joinClassroom(token, trimmed),
      );
      resetForm();
      onOpenChange(false);
      onSuccess(res.data);
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 404) {
          setError(
            'Mã tham gia không chính xác, đã hết hạn hoặc lớp học đã bị lưu trữ.',
          );
        } else if (err.status === 409) {
          setError(
            'Bạn đã bị giáo viên xóa khỏi lớp học này và không thể tham gia lại bằng mã.',
          );
        } else if (err.status === 429) {
          setError(
            'Bạn đã thử nhập mã quá nhiều lần (tối đa 10 lần/phút). Vui lòng chờ 1 phút rồi thử lại.',
          );
        } else {
          setError(
            err.message || 'Không thể tham gia lớp học. Vui lòng thử lại.',
          );
        }
      } else {
        setError(
          'Đã xảy ra lỗi kết nối mạng. Vui lòng kiểm tra lại đường truyền.',
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!submitting) {
          if (!next) resetForm();
          onOpenChange(next);
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold">
              <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <KeyRound aria-hidden className="size-4" />
              </span>
              Tham gia lớp học
            </DialogTitle>
            <DialogDescription className="text-sm text-text-muted">
              Nhập mã tham gia 32 ký tự do giáo viên của bạn cung cấp để gia
              nhập lớp học.
            </DialogDescription>
          </DialogHeader>

          {error && (
            <Alert variant="destructive">
              <AlertCircle aria-hidden className="size-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-2">
            <Label htmlFor="join-code-input" className="text-sm font-semibold">
              Mã tham gia lớp học <span className="text-destructive">*</span>
            </Label>
            <Input
              id="join-code-input"
              placeholder="VD: a1b2c3d4e5f60718293a4b5c6d7e8f90"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              disabled={submitting}
              className="font-mono text-sm tracking-wide"
              autoFocus
              required
            />
            <p className="text-xs text-text-muted">
              Mã gồm 32 ký tự số và chữ cái. Bạn có thể dán trực tiếp mã từ giáo
              viên.
            </p>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Hủy
            </Button>
            <Button type="submit" disabled={submitting || !code.trim()}>
              {submitting ? 'Đang xác thực…' : 'Tham gia lớp'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
