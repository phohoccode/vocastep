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
export const inputClass = 'bg-surface';
// Retained layout alias for domain containers composed with Card asChild.
export const cardClass = 'p-6';

export function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <Card className="flex flex-col items-center gap-3 py-8 text-center text-text-muted">
      <Inbox aria-hidden className="text-primary" />
      <div>{children}</div>
    </Card>
  );
}

export function Loading({
  children = 'Đang tải…',
}: {
  children?: React.ReactNode;
}) {
  return (
    <div className="space-y-5 py-8" role="status" aria-live="polite">
      <p className="flex items-center gap-3 text-text-muted">
        <LoaderCircle aria-hidden className="motion-safe:animate-spin" />
        {children}
      </p>
      <div aria-hidden className="grid gap-4 sm:grid-cols-3">
        <Skeleton className="h-24 rounded-panel" />
        <Skeleton className="h-24 rounded-panel" />
        <Skeleton className="h-24 rounded-panel" />
      </div>
    </div>
  );
}

function errorMessage(error: unknown, auth: boolean): string {
  if (!(error instanceof ApiClientError))
    return 'Không thể tải dữ liệu. Vui lòng thử lại.';
  if (error.status === 0)
    return 'Không thể kết nối tới API. Kiểm tra kết nối và địa chỉ API rồi thử lại.';
  if (error.status === 503 && auth)
    return 'Xác thực đang tắt hoặc chưa khả dụng. Khi phát triển local, cần cấu hình riêng AUTH_ENABLED và các thiết lập xác thực phía API. Không nhập khóa bí mật vào giao diện.';
  if (error.status === 503 || error.status >= 500)
    return 'Máy chủ chưa khả dụng. Vui lòng thử lại sau.';
  if (error.status === 401)
    return 'Không thể đăng nhập. Kiểm tra email và mật khẩu hoặc đăng nhập lại.';
  if (error.status === 403)
    return 'Yêu cầu không được phép. Khi chạy local, kiểm tra WEB_ORIGIN của API khớp với địa chỉ web đang mở.';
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
  return (
    <Alert
      variant="destructive"
      className="space-y-3 rounded-control border border-error bg-surface p-4"
    >
      <CircleAlert aria-hidden />
      <p className="font-medium text-error">{errorMessage(error, auth)}</p>
      {error instanceof ApiClientError &&
        error.requestId &&
        /^[A-Za-z0-9._:-]{1,100}$/.test(error.requestId) && (
          <p className="break-all text-sm text-text-muted">
            Mã hỗ trợ: {error.requestId}
          </p>
        )}
      {onRetry && (
        <Button type="button" className={secondaryButton} onClick={onRetry}>
          <RotateCcw aria-hidden />
          Thử lại
        </Button>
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
    <header className="mb-8 max-w-3xl space-y-4">
      <Badge variant="secondary" className="gap-2 px-3 py-2">
        <Sparkles aria-hidden />
        {step}
      </Badge>
      <h1 className="break-words text-2xl font-bold sm:text-3xl">{title}</h1>
      {children && (
        <div className="leading-relaxed text-text-muted">{children}</div>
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
      className="mt-8 flex flex-wrap items-center justify-between gap-4"
    >
      <p className="text-sm text-text-muted">
        {total} mục · Trang {page} / {Math.max(1, totalPages)}
      </p>
      {totalPages > 1 && (
        <div className="flex gap-3">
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
      className="mb-6 inline-flex min-h-11 items-center text-primary underline underline-offset-4"
      href="/topics"
    >
      <ArrowLeft aria-hidden />
      Trở về chủ đề
    </Link>
  );
}
