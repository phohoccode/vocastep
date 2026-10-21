'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  RotateCcw,
  LoaderCircle,
  CheckCircle2,
  Trash2,
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';
import { uploadApi } from '@/lib/media-upload';
import { AdminError } from './admin-controls';
import { secondaryButton } from '@/components/ui';

export interface MediaCleanupModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface OutstandingSession {
  id: string;
  expiresAt: string;
  cancelled: boolean;
}

export function MediaCleanupModal({
  open,
  onOpenChange,
}: MediaCleanupModalProps) {
  const { session } = useAuth();
  const [sessions, setSessions] = useState<OutstandingSession[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [currentTime] = useState(() => Date.now());

  const loadSessions = useCallback(async () => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const { data } = await session.authenticated(uploadApi.outstanding);
      setSessions(data);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }, [session]);

  useEffect(() => {
    let ignore = false;
    if (open && sessions === null) {
      session
        .authenticated(uploadApi.outstanding)
        .then(({ data }) => {
          if (!ignore) {
            setSessions(data);
            setError(null);
          }
        })
        .catch((e) => {
          if (!ignore) setError(e);
        });
    }
    return () => {
      ignore = true;
    };
  }, [open, sessions, session]);

  const handleCancelSession = async (id: string) => {
    setCancellingId(id);
    setError(null);
    try {
      await session.authenticated((t) => uploadApi.cancel(t, id));
      setSessions((prev) => prev?.filter((s) => s.id !== id) ?? []);
      setFeedback(`Đã hủy và dọn phiên upload ${id}.`);
    } catch (e) {
      setError(e);
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busy && !cancellingId) {
          if (next && sessions === null) {
            void loadSessions();
          }
          onOpenChange(next);
        }
      }}
    >
      <DialogContent className="max-h-[85vh] max-w-lg flex flex-col p-0 rounded-2xl border-border/80 bg-surface shadow-card overflow-hidden">
        <DialogHeader className="p-5 sm:p-6 border-b border-border/40 shrink-0">
          <div className="flex items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <RotateCcw className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
                Tìm phiên upload cần dọn
              </DialogTitle>
              <DialogDescription className="text-xs text-text-muted mt-1 leading-relaxed">
                Kiểm tra các phiên tải tệp tạm thời còn dang dở hoặc chưa được hoàn tất để giải phóng tài nguyên.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="overflow-y-auto p-5 sm:p-6 space-y-4 flex-1 min-w-0">
          {error ? <AdminError error={error} /> : null}

          {feedback && (
            <div className="flex items-center gap-2 rounded-xl border border-success/30 bg-success/10 p-3 text-xs font-semibold text-success">
              <CheckCircle2 className="size-4 shrink-0" aria-hidden />
              <span>{feedback}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 text-xs text-text-muted">
            <p>
              Chỉ hiển thị các phiên tạm thuộc tài khoản hiện tại.
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              className={`${secondaryButton} h-8 text-xs gap-1.5`}
              onClick={() => void loadSessions()}
            >
              {busy ? (
                <LoaderCircle className="size-3.5 animate-spin" />
              ) : (
                <RotateCcw className="size-3.5" />
              )}
              <span>Tải lại</span>
            </Button>
          </div>

          {busy && sessions === null ? (
            <div className="flex flex-col items-center justify-center py-8 text-center text-xs text-text-muted gap-2">
              <LoaderCircle className="size-6 text-primary animate-spin" />
              <span>Đang kiểm tra danh sách phiên upload…</span>
            </div>
          ) : sessions === null || sessions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 rounded-xl border border-dashed border-border/70 bg-muted/20 text-center space-y-2 p-4">
              <CheckCircle2 className="size-8 text-success/80" aria-hidden />
              <p className="text-sm font-semibold text-foreground">
                Không có phiên nào cần dọn
              </p>
              <p className="text-xs text-text-muted">
                Kho lưu trữ tạm thời đang sạch sẽ. Không có phiên tải tệp nào bị treo.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {sessions.map((item) => {
                const isExpired = Date.parse(item.expiresAt) <= currentTime;
                const isCancelling = cancellingId === item.id;

                return (
                  <div
                    key={item.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border/60 bg-muted/20 p-3.5 text-xs min-w-0"
                  >
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-bold text-foreground break-all">
                          {item.id}
                        </span>
                        <Badge
                          variant="outline"
                          className={
                            item.cancelled
                              ? 'border-border text-text-muted'
                              : isExpired
                                ? 'border-amber-300 bg-amber-500/10 text-amber-700'
                                : 'border-primary/30 bg-primary/10 text-primary'
                          }
                        >
                          {item.cancelled
                            ? 'Đã hủy'
                            : isExpired
                              ? 'Hết hạn'
                              : 'Chưa hoàn tất'}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-text-muted">
                        Hết hạn:{' '}
                        <time dateTime={item.expiresAt}>
                          {new Date(item.expiresAt).toLocaleString('vi-VN')}
                        </time>
                      </p>
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy || isCancelling}
                      className={`${secondaryButton} h-8 text-xs shrink-0 gap-1.5`}
                      onClick={() => void handleCancelSession(item.id)}
                    >
                      {isCancelling ? (
                        <LoaderCircle className="size-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="size-3.5 text-destructive" />
                      )}
                      <span>Dọn phiên {item.id.slice(0, 8)}</span>
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="p-4 sm:p-5 border-t border-border/40 shrink-0 flex items-center justify-end bg-muted/20">
          <Button
            type="button"
            variant="outline"
            className={secondaryButton}
            onClick={() => onOpenChange(false)}
          >
            Đóng
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
