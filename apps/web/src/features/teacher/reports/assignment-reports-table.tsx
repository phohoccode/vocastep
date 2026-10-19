'use client';

import { useCallback, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { api, ApiClientError } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';
import type { ReportPeriodQuery } from '@/lib/types';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ClipboardList,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  AlertCircle,
  Lock,
} from 'lucide-react';
import { formatDateTime, formatPercent } from './report-utils';

interface AssignmentReportsTableProps {
  classroomId: string;
  periodQuery: ReportPeriodQuery;
}

export function AssignmentReportsTable({
  classroomId,
  periodQuery,
}: AssignmentReportsTableProps) {
  const { session } = useAuth();
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);

  const loadAssignments = useCallback(() => {
    return session.authenticated(async (token) => {
      const res = await api.classroomReportAssignments(token, classroomId, {
        page,
        limit: 20,
        from: periodQuery.from,
        to: periodQuery.to,
      });
      return {
        items: res.data,
        meta: res.meta,
      };
    });
  }, [session, classroomId, page, periodQuery]);

  const resource = useResource(
    loadAssignments,
    `report:assignments:${classroomId}:p${page}:${periodQuery.from ?? ''}:${periodQuery.to ?? ''}:${refreshKey}`,
  );

  const items = resource.data?.items ?? [];
  const meta = resource.data?.meta;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600">
            <ClipboardList aria-hidden className="size-4" />
          </span>
          <h2 className="text-sm font-bold text-foreground">
            Báo cáo bài tập đã phát hành
          </h2>
        </div>
        {meta && (
          <span className="text-xs text-text-muted">
            Tổng cộng: <strong>{meta.total}</strong> bài tập
          </span>
        )}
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
            <span>Không thể tải danh sách bài tập</span>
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
          <ClipboardList
            aria-hidden
            className="size-10 mx-auto text-text-muted/60"
          />
          <h3 className="text-sm font-semibold text-foreground">
            Không có bài tập nào trong kỳ này
          </h3>
          <p className="text-xs text-text-muted max-w-sm mx-auto">
            Chưa có bài tập nào được phát hành trong khoảng thời gian đã chọn.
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
                    Bài tập
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Hạn nộp
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Hoàn thành
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Quá hạn
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Điểm TB cao nhất
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {items.map((item) => (
                  <tr
                    key={item.assignment.id}
                    className="hover:bg-muted/20 transition-colors"
                  >
                    <td className="px-4 py-3.5">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-foreground">
                            {item.assignment.title}
                          </span>
                          {item.assignment.status === 'ARCHIVED' ? (
                            <Badge
                              variant="outline"
                              className="text-text-muted text-[10px] gap-1"
                            >
                              <Lock aria-hidden className="size-2.5" />
                              Đã lưu trữ
                            </Badge>
                          ) : (
                            <Badge className="bg-blue-500/10 text-blue-600 border-blue-500/20 text-[10px]">
                              Đang phát hành
                            </Badge>
                          )}
                        </div>
                        <div className="text-[11px] text-text-muted">
                          Phát hành:{' '}
                          {formatDateTime(item.assignment.publishedAt)}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-text-muted">
                      {item.assignment.dueAt ? (
                        formatDateTime(item.assignment.dueAt)
                      ) : (
                        <span>Không hạn</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-foreground">
                        {formatPercent(item.completionPercent)}
                      </div>
                      <div className="text-[11px] text-text-muted">
                        {item.completed} / {item.recipients} lượt
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      {item.overdue > 0 ? (
                        <span className="font-bold text-amber-600">
                          {item.overdue} lượt
                        </span>
                      ) : (
                        <span className="text-text-muted">0</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-foreground">
                        {formatPercent(item.averageBestPercent)}
                      </div>
                      <div className="text-[11px] text-text-muted">
                        {item.scoredRecipients} học viên có điểm
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {items.map((item) => (
              <Card
                key={item.assignment.id}
                className="p-4 rounded-xl border border-border/80 bg-surface space-y-3 shadow-2xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-foreground">
                      {item.assignment.title}
                    </span>
                    {item.assignment.status === 'ARCHIVED' ? (
                      <Badge
                        variant="outline"
                        className="text-text-muted text-[10px]"
                      >
                        Lưu trữ
                      </Badge>
                    ) : (
                      <Badge className="bg-blue-500/10 text-blue-600 text-[10px]">
                        Hoạt động
                      </Badge>
                    )}
                  </div>
                  <div className="text-xs text-text-muted">
                    Hạn nộp:{' '}
                    {item.assignment.dueAt
                      ? formatDateTime(item.assignment.dueAt)
                      : 'Không hạn'}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border/40 text-center text-xs">
                  <div>
                    <div className="text-[10px] text-text-muted uppercase">
                      Hoàn thành
                    </div>
                    <div className="font-semibold text-foreground">
                      {formatPercent(item.completionPercent)}
                    </div>
                    <div className="text-[10px] text-text-muted">
                      {item.completed}/{item.recipients}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-text-muted uppercase">
                      Quá hạn
                    </div>
                    <div className="font-semibold text-amber-600">
                      {item.overdue}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-text-muted uppercase">
                      Điểm TB
                    </div>
                    <div className="font-semibold text-foreground">
                      {formatPercent(item.averageBestPercent)}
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
