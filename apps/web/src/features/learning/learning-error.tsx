import { Button } from '@/components/ui/button';
import { ApiClientError } from '@/lib/api-client';
import { secondaryButton } from '@/components/ui';
import { Alert } from '@/components/ui/alert';
import { CircleAlert, RotateCcw } from 'lucide-react';

export function learningErrorMessage(error: unknown) {
  if (!(error instanceof ApiClientError))
    return 'Chưa thể tải bài học. Hãy thử tải lại trạng thái.';
  if (error.code === 'INVALID_RESPONSE')
    return 'Dữ liệu bài học chưa hợp lệ. Hãy tải lại hoặc trở về chủ đề.';
  if (error.status === 0)
    return 'Mất kết nối. Chưa thể xác nhận thao tác đã lưu; hãy tải lại trạng thái trước khi tiếp tục.';
  if (error.status === 401)
    return 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại để tiếp tục.';
  if (error.status === 403) return 'Bạn không có quyền truy cập bài học này.';
  if (error.status === 404)
    return 'Không tìm thấy bài học hoặc bài học không thuộc tài khoản của bạn.';
  if (error.status === 409)
    return 'Trạng thái bài học đã thay đổi hoặc nội dung cần cập nhật. Tải lại trạng thái; nếu vẫn không tiếp tục được, bạn có thể chọn kết thúc phiên.';
  if (error.status === 422)
    return 'Chủ đề chưa có đủ từ vựng và hình/âm thanh phù hợp để luyện tập. Hãy chọn chủ đề khác.';
  if (error.status === 400)
    return 'Câu trả lời hoặc trình độ chưa phù hợp. Hãy kiểm tra rồi tải lại trạng thái.';
  if (error.status === 429)
    return 'Có nhiều thao tác liên tiếp. Hãy chờ một lúc rồi tải lại.';
  return 'Dịch vụ học tập chưa khả dụng. Hãy thử lại sau.';
}

export function LearningError({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry?: () => void;
}) {
  return (
    <Alert
      variant="destructive"
      className="space-y-3 rounded-2xl border border-error/20 bg-error/5 p-5 shadow-xs"
    >
      <div className="flex items-start gap-3">
        <CircleAlert
          aria-hidden
          className="mt-0.5 size-5 shrink-0 text-error"
        />
        <div className="space-y-1">
          <p className="font-semibold text-error text-sm leading-relaxed">
            {learningErrorMessage(error)}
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
      {onRetry && (
        <div className="pt-1">
          <Button type="button" className={secondaryButton} onClick={onRetry}>
            <RotateCcw aria-hidden className="size-4" /> Tải lại trạng thái
          </Button>
        </div>
      )}
    </Alert>
  );
}
