'use client';

import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { AlertTriangle } from 'lucide-react';
import { primaryButton, secondaryButton } from '@/components/ui';

export interface OverwriteFieldSummary {
  field: string;
  label: string;
  oldValue: string;
  newValue: string;
}

interface EnrichmentOverwriteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  overwrites: OverwriteFieldSummary[];
  providerName: string;
  onConfirm: () => void;
  busy?: boolean;
}

export function EnrichmentOverwriteDialog({
  open,
  onOpenChange,
  overwrites,
  providerName,
  onConfirm,
  busy = false,
}: EnrichmentOverwriteDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg space-y-4 rounded-2xl border border-border/80 bg-surface p-6 shadow-card">
        <div className="flex items-center gap-3 border-b border-border/40 pb-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-400">
            <AlertTriangle className="size-5" aria-hidden />
          </span>
          <div>
            <DialogTitle className="text-lg font-bold text-foreground">
              Xác nhận ghi đè dữ liệu
            </DialogTitle>
            <DialogDescription className="text-xs text-text-muted">
              Có {overwrites.length} trường nội dung đang có dữ liệu sẽ bị thay
              thế bằng dữ liệu mới từ nguồn {providerName}.
            </DialogDescription>
          </div>
        </div>

        <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
          {overwrites.map((item) => (
            <div
              key={item.field}
              className="rounded-xl border border-border/60 bg-muted/20 p-3 text-xs space-y-1.5"
            >
              <div className="font-bold text-foreground">{item.label}</div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="space-y-0.5">
                  <span className="font-semibold text-text-muted">
                    Giá trị cũ:
                  </span>
                  <p className="line-clamp-2 rounded bg-destructive/10 p-1 font-mono text-destructive">
                    {item.oldValue}
                  </p>
                </div>
                <div className="space-y-0.5">
                  <span className="font-semibold text-primary">
                    Giá trị mới:
                  </span>
                  <p className="line-clamp-2 rounded bg-primary/10 p-1 font-mono text-primary font-medium">
                    {item.newValue}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>

        <p className="text-xs text-text-muted leading-relaxed">
          Nội dung sau khi áp dụng sẽ được lưu ở trạng thái{' '}
          <strong>DRAFT</strong> (Bản nháp), không tự động xuất bản (PUBLISHED)
          và không làm ảnh hưởng đến 5 hoạt động học hiện có cho đến khi qua quy
          trình duyệt chủ đề.
        </p>

        <DialogFooter className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-border/40">
          <Button
            type="button"
            className={secondaryButton}
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            Hủy bỏ
          </Button>
          <Button
            type="button"
            className={`${primaryButton} gap-1.5 bg-amber-600 hover:bg-amber-700 text-white`}
            onClick={() => {
              onConfirm();
            }}
            disabled={busy}
          >
            {busy ? 'Đang cập nhật…' : 'Xác nhận ghi đè & Lưu vào bản nháp'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
