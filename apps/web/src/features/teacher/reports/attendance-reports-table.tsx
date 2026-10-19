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
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  AlertCircle,
  Lock,
} from 'lucide-react';
import { formatDateTime, formatPercent } from './report-utils';

interface AttendanceReportsTableProps {
  classroomId: string;
  periodQuery: ReportPeriodQuery;
}

export function AttendanceReportsTable({
  classroomId,
  periodQuery,
}: AttendanceReportsTableProps) {
  const { session } = useAuth();
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);

  const loadAttendance = useCallback(() => {
    return session.authenticated(async (token) => {
      const res = await api.classroomReportAttendance(token, classroomId, {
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
    loadAttendance,
    `report:attendance:${classroomId}:p${page}:${periodQuery.from ?? ''}:${periodQuery.to ?? ''}:${refreshKey}`,
  );

  const items = resource.data?.items ?? [];
  const meta = resource.data?.meta;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600">
            <CalendarCheck aria-hidden className="size-4" />
          </span>
          <h2 className="text-sm font-bold text-foreground">
            Báo cáo các buổi điểm danh
          </h2>
        </div>
        {meta && (
          <span className="text-xs text-text-muted">
            Tổng cộng: <strong>{meta.total}</strong> buổi học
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
            <span>Không thể tải danh sách buổi điểm danh</span>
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
          <CalendarCheck
            aria-hidden
            className="size-10 mx-auto text-text-muted/60"
          />
          <h3 className="text-sm font-semibold text-foreground">
            Không có buổi học nào trong kỳ này
          </h3>
          <p className="text-xs text-text-muted max-w-sm mx-auto">
            Chưa có buổi điểm danh nào bắt đầu trong khoảng thời gian đã chọn.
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
                    Buổi học
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Bắt đầu lúc
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Tỷ lệ có mặt
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Chi tiết hiện diện
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Cơ hội
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {items.map((item) => (
                  <tr
                    key={item.session.id}
                    className="hover:bg-muted/20 transition-colors"
                  >
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-foreground">
                          {item.session.title}
                        </span>
                        {item.session.status === 'CLOSED' ? (
                          <Badge
                            variant="outline"
                            className="text-text-muted text-[10px] gap-1"
                          >
                            <Lock aria-hidden className="size-2.5" />
                            Đã đóng
                          </Badge>
                        ) : (
                          <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 text-[10px]">
                            Đang mở
                          </Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-text-muted">
                      {formatDateTime(item.session.startsAt)}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-foreground text-sm">
                        {formatPercent(item.attendancePercent)}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                        <span className="text-emerald-700 font-medium">
                          Có mặt: {item.present}
                        </span>
                        <span className="text-text-muted">•</span>
                        <span className="text-amber-700 font-medium">
                          Muộn: {item.late}
                        </span>
                        <span className="text-text-muted">•</span>
                        <span className="text-destructive font-medium">
                          Vắng: {item.absent}
                        </span>
                        {item.excused > 0 && (
                          <>
                            <span className="text-text-muted">•</span>
                            <span className="text-blue-700 font-medium">
                              Phép: {item.excused}
                            </span>
                          </>
                        )}
                        {item.unmarked > 0 && (
                          <>
                            <span className="text-text-muted">•</span>
                            <span className="text-text-muted font-medium">
                              Chưa điểm: {item.unmarked}
                            </span>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-text-muted">
                      {item.opportunities} lượt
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
                key={item.session.id}
                className="p-4 rounded-xl border border-border/80 bg-surface space-y-3 shadow-2xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-foreground">
                      {item.session.title}
                    </span>
                    {item.session.status === 'CLOSED' ? (
                      <Badge
                        variant="outline"
                        className="text-text-muted text-[10px]"
                      >
                        Đã đóng
                      </Badge>
                    ) : (
                      <Badge className="bg-emerald-500/10 text-emerald-600 text-[10px]">
                        Đang mở
                      </Badge>
                    )}
                  </div>
                  <div className="text-xs text-text-muted">
                    Bắt đầu: {formatDateTime(item.session.startsAt)}
                  </div>
                </div>

                <div className="pt-2 border-t border-border/40 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-text-muted">Tỷ lệ có mặt:</span>
                    <span className="font-bold text-foreground">
                      {formatPercent(item.attendancePercent)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap text-[11px] pt-1">
                    <Badge
                      variant="outline"
                      className="text-emerald-700 bg-emerald-50"
                    >
                      Có mặt: {item.present}
                    </Badge>
                    <Badge
                      variant="outline"
                      className="text-amber-700 bg-amber-50"
                    >
                      Muộn: {item.late}
                    </Badge>
                    <Badge
                      variant="outline"
                      className="text-destructive bg-destructive/10"
                    >
                      Vắng: {item.absent}
                    </Badge>
                    {item.unmarked > 0 && (
                      <Badge variant="secondary" className="text-text-muted">
                        Chưa điểm: {item.unmarked}
                      </Badge>
                    )}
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
