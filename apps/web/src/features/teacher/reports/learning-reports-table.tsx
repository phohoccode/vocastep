'use client';

import { useCallback, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { api, ApiClientError } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';
import { CEFR_CODES, type CefrCode, type ReportPeriodQuery } from '@/lib/types';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  GraduationCap,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  AlertCircle,
} from 'lucide-react';
import { ACTIVITY_TYPE_LABELS, formatPercent } from './report-utils';

interface LearningReportsTableProps {
  classroomId: string;
  periodQuery: ReportPeriodQuery;
}

export function LearningReportsTable({
  classroomId,
  periodQuery,
}: LearningReportsTableProps) {
  const { session } = useAuth();
  const [page, setPage] = useState(1);
  const [selectedLevel, setSelectedLevel] = useState<CefrCode | 'ALL'>('ALL');
  const [refreshKey, setRefreshKey] = useState(0);

  const loadLearning = useCallback(() => {
    return session.authenticated(async (token) => {
      const res = await api.classroomReportLearning(token, classroomId, {
        page,
        limit: 20,
        from: periodQuery.from,
        to: periodQuery.to,
        level: selectedLevel === 'ALL' ? undefined : selectedLevel,
      });
      return {
        items: res.data,
        meta: res.meta,
      };
    });
  }, [session, classroomId, page, selectedLevel, periodQuery]);

  const resource = useResource(
    loadLearning,
    `report:learning:${classroomId}:p${page}:l${selectedLevel}:${periodQuery.from ?? ''}:${periodQuery.to ?? ''}:${refreshKey}`,
  );

  const items = resource.data?.items ?? [];
  const meta = resource.data?.meta;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600">
            <GraduationCap aria-hidden className="size-4" />
          </span>
          <h2 className="text-sm font-bold text-foreground">
            Báo cáo chi tiết hoạt động luyện tập
          </h2>
        </div>

        {/* CEFR Level filter tabs */}
        <div
          role="group"
          aria-label="Lọc theo trình độ CEFR"
          className="flex items-center gap-1 rounded-xl bg-muted/60 p-1 border border-border/50 text-xs overflow-x-auto max-w-full"
        >
          <button
            type="button"
            onClick={() => {
              setSelectedLevel('ALL');
              setPage(1);
            }}
            className={`px-2 py-1 rounded-lg font-medium transition-all shrink-0 ${
              selectedLevel === 'ALL'
                ? 'bg-surface text-primary font-semibold shadow-2xs'
                : 'text-text-muted hover:text-foreground'
            }`}
          >
            Tất cả
          </button>
          {CEFR_CODES.map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => {
                setSelectedLevel(lvl);
                setPage(1);
              }}
              className={`px-2 py-1 rounded-lg font-medium transition-all shrink-0 ${
                selectedLevel === lvl
                  ? 'bg-surface text-primary font-semibold shadow-2xs'
                  : 'text-text-muted hover:text-foreground'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>
      </div>

      {resource.loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4].map((i) => (
            <Card
              key={i}
              className="p-4 rounded-xl border border-border/60 bg-surface"
            >
              <Skeleton className="h-6 w-full" />
            </Card>
          ))}
        </div>
      ) : resource.error ? (
        <Card className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-center space-y-3 shadow-card">
          <div className="flex items-center justify-center gap-2 text-destructive text-sm font-semibold">
            <AlertCircle aria-hidden className="size-4" />
            <span>Không thể tải báo cáo hoạt động luyện tập</span>
          </div>
          <p className="text-xs text-text-muted">
            {resource.error instanceof ApiClientError
              ? resource.error.message
              : 'Đã xảy ra lỗi khi kết nối tới máy chủ.'}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setRefreshKey((k) => k + 1)}
            className="gap-1.5 text-xs h-8"
          >
            <RotateCcw aria-hidden className="size-3.5" />
            <span>Thử lại</span>
          </Button>
        </Card>
      ) : items.length === 0 ? (
        <Card className="rounded-2xl border border-dashed border-border/80 bg-muted/20 py-12 px-4 text-center space-y-2">
          <GraduationCap
            aria-hidden
            className="size-10 mx-auto text-text-muted/60"
          />
          <h3 className="text-sm font-semibold text-foreground">
            Chưa có dữ liệu luyện tập
          </h3>
          <p className="text-xs text-text-muted max-w-sm mx-auto">
            Chưa có lượt làm bài nào của học viên được ghi nhận cho bộ lọc và
            khoảng thời gian này.
          </p>
        </Card>
      ) : (
        <>
          {/* Desktop & Tablet Table */}
          <div className="hidden md:block overflow-x-auto rounded-2xl border border-border/80 bg-surface shadow-card">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted/50 border-b border-border/60 text-text-muted font-medium uppercase tracking-wider text-[11px]">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Chủ đề từ vựng
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Trình độ
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Dạng bài tập
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Lượt hoàn thành
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Điểm đạt
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Độ chính xác
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {items.map((item, idx) => (
                  <tr
                    key={`${item.topic.id}-${item.level}-${item.activityType}-${idx}`}
                    className="hover:bg-muted/20 transition-colors"
                  >
                    <td className="px-4 py-3.5 font-bold text-foreground">
                      {item.topic.title}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge
                        variant="secondary"
                        className="text-[11px] font-bold"
                      >
                        {item.level}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="font-medium text-foreground">
                        {ACTIVITY_TYPE_LABELS[item.activityType] ??
                          item.activityType}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-text-muted">
                      {item.completedAttempts} lượt
                    </td>
                    <td className="px-4 py-3.5 text-text-muted">
                      {item.totalScore !== null && item.maxScore !== null ? (
                        <span>
                          {item.totalScore} / {item.maxScore} (
                          {item.scoredAttempts} lượt chấm)
                        </span>
                      ) : (
                        <span>—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="font-bold text-foreground text-sm">
                        {formatPercent(item.accuracyPercent)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {items.map((item, idx) => (
              <Card
                key={`${item.topic.id}-${item.level}-${item.activityType}-${idx}`}
                className="p-4 rounded-xl border border-border/80 bg-surface space-y-3 shadow-2xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-foreground truncate">
                      {item.topic.title}
                    </span>
                    <Badge
                      variant="secondary"
                      className="text-[10px] font-bold"
                    >
                      {item.level}
                    </Badge>
                  </div>
                  <div className="text-xs text-text-muted font-medium">
                    {ACTIVITY_TYPE_LABELS[item.activityType] ??
                      item.activityType}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border/40 text-center text-xs">
                  <div>
                    <div className="text-[10px] text-text-muted uppercase">
                      Lượt làm
                    </div>
                    <div className="font-semibold text-foreground">
                      {item.completedAttempts}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-text-muted uppercase">
                      Điểm
                    </div>
                    <div className="font-semibold text-foreground">
                      {item.totalScore !== null
                        ? `${item.totalScore}/${item.maxScore}`
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-text-muted uppercase">
                      Chính xác
                    </div>
                    <div className="font-semibold text-foreground">
                      {formatPercent(item.accuracyPercent)}
                    </div>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          {/* Pagination */}
          {meta && meta.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs">
              <span className="text-text-muted">
                Trang {meta.page} / {meta.totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-8 gap-1 text-xs"
                >
                  <ChevronLeft aria-hidden className="size-3.5" />
                  <span>Trước</span>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= meta.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="h-8 gap-1 text-xs"
                >
                  <span>Sau</span>
                  <ChevronRight aria-hidden className="size-3.5" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
