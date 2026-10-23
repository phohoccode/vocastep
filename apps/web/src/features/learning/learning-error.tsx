'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { ApiClientError } from '@/lib/api-client';
import { primaryButton, secondaryButton } from '@/components/ui';
import { Alert } from '@/components/ui/alert';
import {
  CircleAlert,
  AlertTriangle,
  RotateCcw,
  Copy,
  Check,
  BookOpen,
  LogIn,
  WifiOff,
  Lock,
} from 'lucide-react';

export interface ParsedLearningError {
  status: number;
  code: string;
  category:
    | 'not_ready'
    | 'auth'
    | 'forbidden'
    | 'not_found'
    | 'conflict'
    | 'rate_limit'
    | 'system'
    | 'unknown';
  title: string;
  message: string;
  requestId?: string;
  reasons: string[];
  canRetry: boolean;
  suggestExploreOtherTopics: boolean;
  suggestLogin: boolean;
}

export interface PlayableCounts {
  displayCount: number;
  eligibleCount: number;
  minRequired?: number;
}

export function extractPlayableCounts(
  error: ApiClientError,
): PlayableCounts | null {
  for (const detail of error.details) {
    if (
      typeof detail.displayCount === 'number' &&
      typeof detail.eligibleCount === 'number'
    ) {
      return {
        displayCount: detail.displayCount,
        eligibleCount: detail.eligibleCount,
        minRequired: detail.minRequired,
      };
    }
    for (const msg of detail.messages || []) {
      const match =
        /(\d+)\s+mục hiển thị.*?(\d+)\s+từ vựng khác nhau.*?(\d+)\s+từ/i.exec(
          msg,
        );
      if (match) {
        return {
          displayCount: parseInt(match[1], 10),
          eligibleCount: parseInt(match[2], 10),
          minRequired: parseInt(match[3], 10),
        };
      }
    }
  }
  return null;
}

export function parseLearningError(error: unknown): ParsedLearningError {
  if (!(error instanceof ApiClientError)) {
    return {
      status: -1,
      code: 'UNKNOWN_ERROR',
      category: 'unknown',
      title: 'Lỗi không xác định',
      message: 'Chưa thể tải bài học. Hãy thử tải lại trạng thái.',
      reasons: [],
      canRetry: true,
      suggestExploreOtherTopics: false,
      suggestLogin: false,
    };
  }

  const status = error.status;
  const code = (error.code || '').toUpperCase();
  const reasons = (error.reasons || []).map((r) => r.toUpperCase());
  const allCodes = [code, ...reasons];
  const requestId =
    error.requestId && /^[A-Za-z0-9._:-]{1,100}$/.test(error.requestId)
      ? error.requestId
      : undefined;

  // 1. Network / Disconnection (status 0)
  if (status === 0 || code === 'NETWORK_ERROR') {
    return {
      status,
      code,
      category: 'system',
      title: 'Mất kết nối mạng',
      message:
        'Mất kết nối. Chưa thể xác nhận thao tác đã lưu; hãy tải lại trạng thái trước khi tiếp tục.',
      requestId,
      reasons,
      canRetry: true,
      suggestExploreOtherTopics: false,
      suggestLogin: false,
    };
  }

  // 2. Authentication expired (401)
  if (status === 401) {
    return {
      status,
      code,
      category: 'auth',
      title: 'Phiên đăng nhập đã hết hạn',
      message: 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại để tiếp tục.',
      requestId,
      reasons,
      canRetry: false,
      suggestExploreOtherTopics: false,
      suggestLogin: true,
    };
  }

  // 3. Permission denied (403)
  if (status === 403) {
    return {
      status,
      code,
      category: 'forbidden',
      title: 'Không có quyền truy cập',
      message: 'Bạn không có quyền truy cập bài học này.',
      requestId,
      reasons,
      canRetry: false,
      suggestExploreOtherTopics: true,
      suggestLogin: false,
    };
  }

  // 4. Not found (404)
  if (status === 404) {
    return {
      status,
      code,
      category: 'not_found',
      title: 'Không tìm thấy nội dung',
      message:
        'Không tìm thấy bài học hoặc bài học không thuộc tài khoản của bạn.',
      requestId,
      reasons,
      canRetry: false,
      suggestExploreOtherTopics: true,
      suggestLogin: false,
    };
  }

  // 5. State conflict / Content modified (409)
  if (status === 409) {
    return {
      status,
      code,
      category: 'conflict',
      title: 'Trạng thái bài học đã thay đổi',
      message:
        'Trạng thái bài học đã thay đổi hoặc nội dung cần cập nhật. Tải lại trạng thái; nếu vẫn không tiếp tục được, bạn có thể chọn kết thúc phiên.',
      requestId,
      reasons,
      canRetry: true,
      suggestExploreOtherTopics: false,
      suggestLogin: false,
    };
  }

  // 6. Bad request / Invalid answer parameters (400)
  if (status === 400) {
    return {
      status,
      code,
      category: 'not_ready',
      title: 'Yêu cầu chưa phù hợp',
      message:
        'Câu trả lời hoặc trình độ chưa phù hợp. Hãy kiểm tra rồi tải lại trạng thái.',
      requestId,
      reasons,
      canRetry: true,
      suggestExploreOtherTopics: false,
      suggestLogin: false,
    };
  }

  // 7. Rate limit (429)
  if (status === 429) {
    return {
      status,
      code,
      category: 'rate_limit',
      title: 'Thao tác quá nhanh',
      message: 'Có nhiều thao tác liên tiếp. Hãy chờ một lúc rồi tải lại.',
      requestId,
      reasons,
      canRetry: true,
      suggestExploreOtherTopics: false,
      suggestLogin: false,
    };
  }

  // 8. Invalid JSON response from server
  if (code === 'INVALID_RESPONSE') {
    return {
      status,
      code,
      category: 'unknown',
      title: 'Dữ liệu chưa hợp lệ',
      message:
        'Dữ liệu bài học chưa hợp lệ. Hãy tải lại hoặc trở về chủ đề.',
      requestId,
      reasons,
      canRetry: true,
      suggestExploreOtherTopics: true,
      suggestLogin: false,
    };
  }

  // 9. Server errors (500, 502, 503, 504)
  if (status >= 500) {
    return {
      status,
      code,
      category: 'system',
      title: 'Dịch vụ học tập chưa khả dụng',
      message: 'Dịch vụ học tập chưa khả dụng. Hãy thử lại sau.',
      requestId,
      reasons,
      canRetry: true,
      suggestExploreOtherTopics: false,
      suggestLogin: false,
    };
  }

  // 10. Unprocessable Entity (422) — Detailed breakdown based on actual server codes
  if (status === 422) {
    // A. Specific reason: Topic not published
    if (
      allCodes.includes('TOPIC_NOT_PUBLISHED') ||
      allCodes.includes('UNPUBLISHED_CONTENT')
    ) {
      return {
        status,
        code,
        category: 'not_ready',
        title: 'Chủ đề chưa phát hành',
        message:
          'Chủ đề này chưa được phát hành để luyện tập. Bạn có thể chọn chủ đề khác hoặc quay lại sau.',
        requestId,
        reasons,
        canRetry: false,
        suggestExploreOtherTopics: true,
        suggestLogin: false,
      };
    }

    // B1. Specific reason: Not enough distinct playable vocabulary
    if (
      allCodes.includes('NOT_ENOUGH_PLAYABLE_VOCABULARY') ||
      allCodes.includes('INSUFFICIENT_DISTINCT_WORDS')
    ) {
      const counts = extractPlayableCounts(error);
      let message = counts
        ? `Chủ đề có ${counts.displayCount} mục hiển thị nhưng hiện chỉ có ${counts.eligibleCount} từ vựng khác nhau đủ điều kiện luyện tập; cần tối thiểu ${counts.minRequired ?? 5} từ.`
        : 'Chủ đề hiện chưa đủ số từ khác nhau đáp ứng điều kiện để bắt đầu học.';

      if (allCodes.includes('ACTIVITY_MEDIA_NOT_READY')) {
        let mediaNote =
          'Hình ảnh hoặc âm thanh cần được chuẩn bị riêng biệt cho các hoạt động luyện tập.';
        for (const d of error.details) {
          for (const m of d.messages || []) {
            if (
              m.includes(
                'share the same practice images and pronunciation audio',
              )
            ) {
              mediaNote =
                'Một số từ vựng đang dùng chung hình ảnh minh họa và âm thanh phát âm; cần chuẩn bị tư liệu riêng biệt.';
              break;
            } else if (m.includes('share the same practice image')) {
              mediaNote =
                'Một số từ vựng đang dùng chung hình ảnh minh họa; cần chuẩn bị tư liệu riêng biệt.';
              break;
            } else if (m.includes('share the same pronunciation audio')) {
              mediaNote =
                'Một số từ vựng đang dùng chung âm thanh phát âm; cần chuẩn bị tư liệu riêng biệt.';
              break;
            }
          }
        }
        message += ` ${mediaNote}`;
      }

      return {
        status,
        code,
        category: 'not_ready',
        title: 'Chưa đủ từ vựng phân biệt để luyện tập',
        message,
        requestId,
        reasons,
        canRetry: false,
        suggestExploreOtherTopics: true,
        suggestLogin: false,
      };
    }

    // B2. Specific reason: Other insufficient vocabulary / senses
    if (
      allCodes.includes('INSUFFICIENT_APPROVED_SENSES') ||
      allCodes.includes('INSUFFICIENT_VOCABULARY') ||
      allCodes.includes('INSUFFICIENT_SENSES')
    ) {
      return {
        status,
        code,
        category: 'not_ready',
        title: 'Chủ đề chưa đủ từ vựng',
        message:
          'Chủ đề chưa có đủ số lượng từ vựng đạt chuẩn để tạo bài luyện tập. Hãy chọn chủ đề khác.',
        requestId,
        reasons,
        canRetry: false,
        suggestExploreOtherTopics: true,
        suggestLogin: false,
      };
    }

    // C. Specific reason: Missing approved images
    if (
      allCodes.includes('MISSING_APPROVED_IMAGES') ||
      allCodes.includes('MISSING_IMAGE') ||
      allCodes.includes('UNAPPROVED_IMAGE')
    ) {
      return {
        status,
        code,
        category: 'not_ready',
        title: 'Chưa đủ hình ảnh minh họa',
        message:
          'Một số từ vựng trong chủ đề chưa có hình ảnh minh họa được duyệt. Hãy chọn chủ đề khác hoặc quay lại sau.',
        requestId,
        reasons,
        canRetry: false,
        suggestExploreOtherTopics: true,
        suggestLogin: false,
      };
    }

    // D. Specific reason: Missing approved audio
    if (
      allCodes.includes('MISSING_APPROVED_AUDIO') ||
      allCodes.includes('MISSING_AUDIO')
    ) {
      return {
        status,
        code,
        category: 'not_ready',
        title: 'Chưa đủ âm thanh phát âm',
        message:
          'Một số từ vựng trong chủ đề chưa có bản phát âm âm thanh được duyệt. Hãy chọn chủ đề khác hoặc quay lại sau.',
        requestId,
        reasons,
        canRetry: false,
        suggestExploreOtherTopics: true,
        suggestLogin: false,
      };
    }

    // E. Specific reason: Content review pending
    if (allCodes.includes('CONTENT_REVIEW_PENDING')) {
      return {
        status,
        code,
        category: 'not_ready',
        title: 'Nội dung đang chờ biên tập duyệt',
        message:
          'Nội dung học tập đang trong quá trình chuẩn bị xuất bản. Hãy chọn chủ đề khác hoặc quay lại sau.',
        requestId,
        reasons,
        canRetry: false,
        suggestExploreOtherTopics: true,
        suggestLogin: false,
      };
    }

    // F. Specific reason: Content level mismatch
    if (allCodes.includes('CONTENT_LEVEL_MISMATCH')) {
      return {
        status,
        code,
        category: 'not_ready',
        title: 'Nội dung cần điều chỉnh trình độ',
        message:
          'Nội dung học tập cần được kiểm tra lại mức độ phù hợp với trình độ CEFR. Hãy chọn chủ đề khác.',
        requestId,
        reasons,
        canRetry: false,
        suggestExploreOtherTopics: true,
        suggestLogin: false,
      };
    }

    // G. Specific reason: Media not ready / activity media not ready
    if (
      allCodes.includes('MEDIA_NOT_READY') ||
      allCodes.includes('ACTIVITY_MEDIA_NOT_READY') ||
      allCodes.includes('INSUFFICIENT_MEDIA') ||
      allCodes.includes('MISSING_MEDIA')
    ) {
      let message =
        allCodes.includes('ACTIVITY_MEDIA_NOT_READY')
          ? 'Hình ảnh hoặc âm thanh cần được chuẩn bị riêng biệt cho các hoạt động luyện tập này.'
          : 'Một số tư liệu hình ảnh hoặc âm thanh chưa sẵn sàng cho bài luyện tập. Hãy chọn chủ đề khác.';

      for (const d of error.details) {
        for (const m of d.messages || []) {
          if (
            m.includes('share the same practice images and pronunciation audio')
          ) {
            message =
              'Một số từ vựng đang dùng chung hình ảnh minh họa và âm thanh phát âm; cần chuẩn bị tư liệu riêng biệt cho hoạt động này.';
            break;
          } else if (m.includes('share the same practice image')) {
            message =
              'Một số từ vựng đang dùng chung hình ảnh minh họa; cần chuẩn bị tư liệu riêng biệt cho hoạt động này.';
            break;
          } else if (m.includes('share the same pronunciation audio')) {
            message =
              'Một số từ vựng đang dùng chung âm thanh phát âm; cần chuẩn bị tư liệu riêng biệt cho hoạt động này.';
            break;
          }
        }
      }

      return {
        status,
        code,
        category: 'not_ready',
        title: allCodes.includes('ACTIVITY_MEDIA_NOT_READY')
          ? 'Tư liệu hoạt động chưa sẵn sàng'
          : 'Tư liệu học tập chưa sẵn sàng',
        message,
        requestId,
        reasons,
        canRetry: false,
        suggestExploreOtherTopics: true,
        suggestLogin: false,
      };
    }

    // H. Specific reason: Content quality review required
    if (allCodes.includes('CONTENT_QUALITY_REVIEW_REQUIRED')) {
      return {
        status,
        code,
        category: 'not_ready',
        title: 'Cần kiểm duyệt chất lượng',
        message:
          'Chủ đề cần được kiểm duyệt chất lượng nội dung trước khi luyện tập. Hãy chọn chủ đề khác.',
        requestId,
        reasons,
        canRetry: false,
        suggestExploreOtherTopics: true,
        suggestLogin: false,
      };
    }

    // I. Specific reason: Insufficient distinct items
    if (allCodes.includes('INSUFFICIENT_DISTINCT_ITEMS')) {
      return {
        status,
        code,
        category: 'not_ready',
        title: 'Chưa đủ câu hỏi phân biệt',
        message:
          'Chủ đề chưa có đủ số lượng câu hỏi phân biệt cho các hoạt động. Vui lòng chọn chủ đề khác.',
        requestId,
        reasons,
        canRetry: false,
        suggestExploreOtherTopics: true,
        suggestLogin: false,
      };
    }

    // J. Specific reason: Topic not learning ready
    if (
      allCodes.includes('LEARNING_TOPIC_NOT_READY') ||
      allCodes.includes('TOPIC_NOT_LEARNING_READY') ||
      allCodes.includes('TOPIC_NOT_READY')
    ) {
      return {
        status,
        code,
        category: 'not_ready',
        title: 'Chủ đề chưa sẵn sàng luyện tập',
        message:
          'Chủ đề này đang trong giai đoạn biên tập và chưa đáp ứng đầy đủ điều kiện để tạo bài luyện tập. Hãy chọn chủ đề khác.',
        requestId,
        reasons,
        canRetry: false,
        suggestExploreOtherTopics: true,
        suggestLogin: false,
      };
    }

    // F. Generic 422 fallback without specific reason from backend
    // NEVER falsely claims missing images/audio when details is empty!
    return {
      status,
      code,
      category: 'not_ready',
      title: 'Chưa thể bắt đầu học chủ đề này',
      message:
        'Hiện chưa thể bắt đầu học chủ đề này. Nội dung có thể chưa đáp ứng điều kiện luyện tập. Hãy thử chủ đề khác hoặc liên hệ hỗ trợ và cung cấp mã yêu cầu.',
      requestId,
      reasons,
      canRetry: false,
      suggestExploreOtherTopics: true,
      suggestLogin: false,
    };
  }

  // Fallback for any other HTTP code
  return {
    status,
    code,
    category: 'unknown',
    title: 'Dịch vụ học tập chưa khả dụng',
    message: 'Dịch vụ học tập chưa khả dụng. Hãy thử lại sau.',
    requestId,
    reasons,
    canRetry: true,
    suggestExploreOtherTopics: false,
    suggestLogin: false,
  };
}

export function learningErrorMessage(error: unknown): string {
  return parseLearningError(error).message;
}

export function LearningError({
  error,
  onRetry,
  className,
}: {
  error: unknown;
  onRetry?: () => void;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const parsed = parseLearningError(error);

  const handleCopyRequestId = () => {
    if (!parsed.requestId) return;
    void navigator.clipboard.writeText(parsed.requestId).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const isNotReady = parsed.category === 'not_ready';
  const isAuth = parsed.category === 'auth' || parsed.category === 'forbidden';

  const alertVariant = isNotReady ? 'default' : 'destructive';
  const alertStyles = isNotReady
    ? 'border-amber-500/30 bg-amber-500/10 text-amber-950 dark:text-amber-200'
    : isAuth
      ? 'border-indigo-500/30 bg-indigo-500/10 text-indigo-950 dark:text-indigo-200'
      : 'border-error/20 bg-error/5 text-error';

  return (
    <Alert
      role="alert"
      aria-live="polite"
      variant={alertVariant}
      className={`space-y-3.5 rounded-2xl border p-5 shadow-xs transition-all ${alertStyles} ${className || ''}`}
    >
      <div className="flex items-start gap-3">
        {isNotReady ? (
          <AlertTriangle
            aria-hidden
            className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400"
          />
        ) : isAuth ? (
          <Lock
            aria-hidden
            className="mt-0.5 size-5 shrink-0 text-indigo-600 dark:text-indigo-400"
          />
        ) : parsed.category === 'system' && parsed.status === 0 ? (
          <WifiOff
            aria-hidden
            className="mt-0.5 size-5 shrink-0 text-error"
          />
        ) : (
          <CircleAlert
            aria-hidden
            className="mt-0.5 size-5 shrink-0 text-error"
          />
        )}

        <div className="space-y-1.5 flex-1 min-w-0">
          <h4 className="font-bold text-sm leading-snug tracking-tight">
            {parsed.title}
          </h4>
          <p className="text-xs sm:text-sm leading-relaxed opacity-90">
            {parsed.message}
          </p>

          {/* Support ID with Safe Copy Button */}
          {parsed.requestId && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <div className="inline-flex items-center gap-1.5 rounded-md border border-border/60 bg-surface px-2.5 py-1 text-xs font-mono text-text-muted shadow-2xs">
                <span className="font-sans font-medium text-text-muted/80 text-[11px]">
                  Mã hỗ trợ:
                </span>
                <span className="select-all font-semibold text-foreground">
                  {parsed.requestId}
                </span>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleCopyRequestId}
                className="h-7 px-2 text-xs text-text-muted hover:text-foreground gap-1"
                aria-label="Sao chép mã hỗ trợ"
              >
                {copied ? (
                  <>
                    <Check className="size-3.5 text-emerald-600" />
                    <span className="text-emerald-700 font-medium text-[11px]">
                      Đã sao chép
                    </span>
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5" />
                    <span className="text-[11px]">Sao chép mã</span>
                  </>
                )}
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Suggested Action Row */}
      <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-border/40">
        {parsed.suggestExploreOtherTopics && (
          <Link
            href="/topics"
            className={`${secondaryButton} text-xs h-8 px-3.5 font-semibold gap-1.5`}
          >
            <BookOpen className="size-3.5" />
            <span>Khám phá chủ đề khác</span>
          </Link>
        )}

        {onRetry && (
          <Button
            type="button"
            className={`${secondaryButton} text-xs h-8 px-3.5 font-semibold gap-1.5`}
            onClick={onRetry}
          >
            <RotateCcw aria-hidden className="size-3.5" />
            <span>Tải lại trạng thái</span>
          </Button>
        )}

        {parsed.suggestLogin && (
          <Link
            href="/login"
            className={`${primaryButton} text-xs h-8 px-3.5 font-semibold gap-1.5`}
          >
            <LogIn className="size-3.5" />
            <span>Đăng nhập lại</span>
          </Link>
        )}
      </div>
    </Alert>
  );
}
