import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ApiClientError } from '@/lib/api-client';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  LoaderCircle,
  RotateCcw,
  Sparkles,
  Inbox,
} from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Card } from '@/components/ui/card';

// Semantic links and domain containers use the same source/variants as controls.
export const primaryButton = buttonVariants();
export const secondaryButton = buttonVariants({ variant: 'outline' });
export const inputClass =
  'bg-surface border-border/80 shadow-xs transition-colors focus-visible:border-primary focus-visible:ring-primary/20';
// Retained layout alias for domain containers composed with Card asChild.
export const cardClass = 'p-6 sm:p-7 shadow-xs border-border/70';

export function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <Card className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border/80 bg-surface/60 py-12 text-center text-text-muted shadow-none">
      <span className="flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Inbox aria-hidden className="size-6" />
      </span>
      <div className="max-w-md text-sm leading-relaxed">{children}</div>
    </Card>
  );
}

export function Loading({
  children = 'Đang tải…',
}: {
  children?: React.ReactNode;
}) {
  return (
    <div className="space-y-6 py-8" role="status" aria-live="polite">
      <div className="flex items-center gap-3 text-sm font-medium text-text-muted">
        <LoaderCircle
          aria-hidden
          className="text-primary motion-safe:animate-spin"
        />
        <span>{children}</span>
      </div>
      <div aria-hidden className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-3 rounded-2xl border border-border/60 bg-surface/50 p-5">
          <Skeleton className="h-5 w-24 rounded-md" />
          <Skeleton className="h-8 w-full rounded-md" />
          <Skeleton className="h-4 w-3/4 rounded-md" />
        </div>
        <div className="space-y-3 rounded-2xl border border-border/60 bg-surface/50 p-5">
          <Skeleton className="h-5 w-24 rounded-md" />
          <Skeleton className="h-8 w-full rounded-md" />
          <Skeleton className="h-4 w-3/4 rounded-md" />
        </div>
        <div className="space-y-3 rounded-2xl border border-border/60 bg-surface/50 p-5">
          <Skeleton className="h-5 w-24 rounded-md" />
          <Skeleton className="h-8 w-full rounded-md" />
          <Skeleton className="h-4 w-3/4 rounded-md" />
        </div>
      </div>
    </div>
  );
}

export function errorMessage(error: unknown, auth = false): string {
  if (!(error instanceof ApiClientError))
    return 'Không thể tải dữ liệu. Vui lòng thử lại.';
  if (error.status === 0)
    return auth
      ? 'Không thể kết nối tới dịch vụ xác thực. Kiểm tra kết nối mạng và địa chỉ API.'
      : 'Không thể kết nối tới máy chủ. Kiểm tra kết nối mạng và địa chỉ API rồi thử lại.';
  if (error.status === 503 && auth)
    return 'Xác thực đang tắt hoặc chưa khả dụng. Khi phát triển local, cần cấu hình riêng AUTH_ENABLED và các thiết lập xác thực phía API. Không nhập khóa bí mật vào giao diện.';
  if (error.status === 503 || error.status >= 500)
    return 'Máy chủ chưa khả dụng. Vui lòng thử lại sau.';
  if (error.status === 401)
    return auth
      ? 'Không thể đăng nhập. Kiểm tra email và mật khẩu hoặc đăng nhập lại.'
      : 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.';
  if (error.status === 403)
    return 'Tài khoản của bạn không có quyền thực hiện thao tác hoặc truy cập nội dung này. Vui lòng kiểm tra vai trò tài khoản hoặc quay lại trang được cấp quyền.';
  if (error.status === 404) return 'Nội dung này không còn khả dụng.';
  if (error.status === 409)
    return 'Không thể tạo tài khoản với thông tin này. Hãy kiểm tra lại hoặc đăng nhập.';
  if (error.status === 429)
    return 'Bạn đã gửi nhiều yêu cầu. Hãy chờ một lúc rồi thử lại.';
  if (error.code === 'VALIDATION_ERROR' || error.status === 422)
    return 'Thông tin chưa hợp lệ. Vui lòng kiểm tra các trường bên dưới.';
  return 'Yêu cầu chưa thực hiện được. Vui lòng thử lại.';
}

export function ErrorNotice({
  error,
  onRetry,
  auth = false,
}: {
  error: unknown;
  onRetry?: () => void;
  auth?: boolean;
}) {
  const is403 = error instanceof ApiClientError && error.status === 403;
  const is401 = error instanceof ApiClientError && error.status === 401;

  return (
    <Alert
      variant="destructive"
      className="space-y-3 rounded-xl border border-error/20 bg-error/5 p-5 shadow-xs"
    >
      <div className="flex items-start gap-3">
        <CircleAlert aria-hidden className="mt-0.5 text-error shrink-0" />
        <div className="space-y-1">
          <p className="font-semibold text-error">
            {errorMessage(error, auth)}
          </p>
          {error instanceof ApiClientError &&
            error.requestId &&
            /^[A-Za-z0-9._:-]{1,100}$/.test(error.requestId) && (
              <p className="break-all font-mono text-xs text-text-muted">
                Mã hỗ trợ: {error.requestId}
              </p>
            )}
        </div>
      </div>
      {!is403 && onRetry && (
        <div className="pt-1">
          <Button type="button" className={secondaryButton} onClick={onRetry}>
            <RotateCcw aria-hidden />
            Thử lại
          </Button>
        </div>
      )}
      {is401 && !auth && (
        <div className="pt-1">
          <Link href="/login" className={secondaryButton}>
            Đăng nhập lại
          </Link>
        </div>
      )}
    </Alert>
  );
}

export function PageHeading({
  step,
  title,
  children,
}: {
  step: string;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="mb-8 max-w-3xl space-y-3">
      <Badge
        variant="secondary"
        className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary-soft/80 px-3 py-1 text-xs font-semibold text-primary shadow-2xs"
      >
        <Sparkles aria-hidden className="size-3.5 text-primary" />
        <span>{step}</span>
      </Badge>
      <h1 className="break-words text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl lg:text-4xl">
        {title}
      </h1>
      {children && (
        <div className="leading-relaxed text-text-muted text-base sm:text-lg">
          {children}
        </div>
      )}
    </header>
  );
}

export function Pagination({
  page,
  totalPages,
  onPage,
  total,
}: {
  page: number;
  totalPages: number;
  total: number;
  onPage: (page: number) => void;
}) {
  return (
    <nav
      aria-label="Phân trang"
      className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-border/60 pt-6"
    >
      <p className="text-sm text-text-muted">
        <span className="font-medium text-foreground">{total}</span> mục · Trang{' '}
        <span className="font-medium text-foreground">{page}</span> /{' '}
        {Math.max(1, totalPages)}
      </p>
      {totalPages > 1 && (
        <div className="flex items-center gap-2">
          <Button
            type="button"
            className={secondaryButton}
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
          >
            <ChevronLeft aria-hidden />
            Trang trước
          </Button>
          <Button
            type="button"
            className={secondaryButton}
            disabled={page >= totalPages}
            onClick={() => onPage(page + 1)}
          >
            Trang sau
            <ChevronRight aria-hidden />
          </Button>
        </div>
      )}
    </nav>
  );
}

export function BackToTopics() {
  return (
    <Link
      className="group mb-6 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-primary transition-colors hover:text-primary-hover"
      href="/topics"
    >
      <ArrowLeft
        aria-hidden
        className="transition-transform group-hover:-translate-x-1"
      />
      Trở về chủ đề
    </Link>
  );
}
