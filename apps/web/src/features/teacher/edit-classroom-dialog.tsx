'use client';

import { useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { api, ApiClientError } from '@/lib/api-client';
import {
  CEFR_CODES,
  type CefrCode,
  type ClassroomTeacherView,
} from '@/lib/types';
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
import { Textarea } from '@/components/ui/textarea';
import { NativeSelect } from '@/components/ui/native-select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Pencil, AlertCircle } from 'lucide-react';

interface EditClassroomDialogProps {
  classroom: ClassroomTeacherView;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (classroom: ClassroomTeacherView) => void;
}

export function EditClassroomDialog({
  classroom,
  open,
  onOpenChange,
  onSuccess,
}: EditClassroomDialogProps) {
  const { session } = useAuth();
  const [name, setName] = useState(classroom.name);
  const [description, setDescription] = useState(classroom.description ?? '');
  const [targetCefrLevel, setTargetCefrLevel] = useState<string>(
    classroom.targetCefrLevel ?? '',
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleOpenChange(next: boolean) {
    if (!submitting) {
      if (next) {
        setName(classroom.name);
        setDescription(classroom.description ?? '');
        setTargetCefrLevel(classroom.targetCefrLevel ?? '');
        setError(null);
      }
      onOpenChange(next);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!session || submitting) return;

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Tên lớp học không được để trống.');
      return;
    }
    if (trimmedName.length > 160) {
      setError('Tên lớp học không được vượt quá 160 ký tự.');
      return;
    }

    const trimmedDesc = description.trim();
    if (trimmedDesc.length > 1000) {
      setError('Mô tả lớp học không được vượt quá 1000 ký tự.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const res = await session.authenticated(async (token) =>
        api.updateClassroom(token, classroom.id, {
          name: trimmedName,
          description: trimmedDesc ? trimmedDesc : null,
          targetCefrLevel: targetCefrLevel
            ? (targetCefrLevel as CefrCode)
            : null,
        }),
      );
      onOpenChange(false);
      onSuccess(res.data);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(
          err.message || 'Không thể cập nhật lớp học. Vui lòng thử lại.',
        );
      } else {
        setError('Đã xảy ra lỗi kết nối. Vui lòng kiểm tra lại mạng.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold">
              <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Pencil aria-hidden className="size-4" />
              </span>
              Chỉnh sửa thông tin lớp học
            </DialogTitle>
            <DialogDescription className="text-sm text-text-muted">
              Cập nhật tên, mô tả hoặc mục tiêu trình độ CEFR của lớp học.
            </DialogDescription>
          </DialogHeader>

          {error && (
            <Alert variant="destructive">
              <AlertCircle aria-hidden className="size-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="space-y-2">
            <Label
              htmlFor="edit-classroom-name"
              className="text-sm font-semibold"
            >
              Tên lớp học <span className="text-destructive">*</span>
            </Label>
            <Input
              id="edit-classroom-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={submitting}
              maxLength={160}
              required
            />
            <p className="text-xs text-text-muted text-right">
              {name.length}/160 ký tự
            </p>
          </div>

          <div className="space-y-2">
            <Label
              htmlFor="edit-classroom-desc"
              className="text-sm font-semibold"
            >
              Mô tả lớp học{' '}
              <span className="text-text-muted font-normal">(tùy chọn)</span>
            </Label>
            <Textarea
              id="edit-classroom-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={submitting}
              rows={3}
              maxLength={1000}
            />
            <p className="text-xs text-text-muted text-right">
              {description.length}/1000 ký tự
            </p>
          </div>

          <div className="space-y-2">
            <Label
              htmlFor="edit-classroom-level"
              className="text-sm font-semibold"
            >
              Mục tiêu trình độ CEFR{' '}
              <span className="text-text-muted font-normal">(tùy chọn)</span>
            </Label>
            <NativeSelect
              id="edit-classroom-level"
              value={targetCefrLevel}
              onChange={(e) => setTargetCefrLevel(e.target.value)}
              disabled={submitting}
            >
              <option value="">Không giới hạn / Đa trình độ</option>
              {CEFR_CODES.map((code) => (
                <option key={code} value={code}>
                  Cấp độ {code}
                </option>
              ))}
            </NativeSelect>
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
            <Button type="submit" disabled={submitting || !name.trim()}>
              {submitting ? 'Đang lưu…' : 'Lưu thay đổi'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
