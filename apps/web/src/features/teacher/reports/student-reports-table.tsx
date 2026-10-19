'use client';

import { useCallback, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { api, ApiClientError } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';
import type { ReportPeriodQuery, ReportStudentItem } from '@/lib/types';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Users,
  ChevronLeft,
  ChevronRight,
  Eye,
  RotateCcw,
  AlertCircle,
} from 'lucide-react';
import { formatPercent } from './report-utils';
import { StudentReportDetailDialog } from './student-report-detail-dialog';

interface StudentReportsTableProps {
  classroomId: string;
  periodQuery: ReportPeriodQuery;
}

export function StudentReportsTable({
  classroomId,
  periodQuery,
}: StudentReportsTableProps) {
  const { session } = useAuth();
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);

  // Selected student for detail dialog
  const [selectedStudent, setSelectedStudent] =
    useState<ReportStudentItem | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  const loadStudents = useCallback(() => {
    return session.authenticated(async (token) => {
      const res = await api.classroomReportStudents(token, classroomId, {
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
    loadStudents,
    `report:students:${classroomId}:p${page}:${periodQuery.from ?? ''}:${periodQuery.to ?? ''}:${refreshKey}`,
  );

  const items = resource.data?.items ?? [];
  const meta = resource.data?.meta;

  const handleOpenDetail = (student: ReportStudentItem) => {
    setSelectedStudent(student);
    setDetailOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Users aria-hidden className="size-4" />
          </span>
          <h2 className="text-sm font-bold text-foreground">
            Báo cáo tiến độ từng học viên
          </h2>
        </div>
        {meta && (
          <span className="text-xs text-text-muted">
            Tổng cộng: <strong>{meta.total}</strong> học viên
          </span>
        )}
      </div>

      {resource.loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((i) => (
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
            <span>Không thể tải danh sách học viên</span>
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
          <Users aria-hidden className="size-10 mx-auto text-text-muted/60" />
          <h3 className="text-sm font-semibold text-foreground">
            Không có dữ liệu học viên
          </h3>
          <p className="text-xs text-text-muted max-w-sm mx-auto">
            Lớp học chưa có học viên hoạt động hoặc chưa có dữ liệu ghi nhận
            trong khoảng thời gian này.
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
                    Học viên
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Bài tập hoàn thành
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Chuyên cần
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Độ chính xác từ vựng
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Chi tiết
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {items.map((item) => (
                  <tr
                    key={item.student.id}
                    className="hover:bg-muted/20 transition-colors"
                  >
                    <td className="px-4 py-3.5 font-bold text-foreground">
                      {item.student.displayName}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="space-y-0.5">
                        <div className="font-semibold text-foreground">
                          {formatPercent(item.assignments.completionPercent)}
                        </div>
                        <div className="text-[11px] text-text-muted">
                          {item.assignments.completed}/
                          {item.assignments.recipients} bài
                          {item.assignments.overdue > 0 && (
                            <span className="text-amber-600 font-medium ml-1">
                              ({item.assignments.overdue} quá hạn)
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="space-y-0.5">
                        <div className="font-semibold text-foreground">
                          {formatPercent(item.attendance.attendancePercent)}
                        </div>
                        <div className="text-[11px] text-text-muted">
                          {item.attendance.present} có mặt /{' '}
                          {item.attendance.opportunities} buổi
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="space-y-0.5">
                        <div className="font-semibold text-foreground">
                          {formatPercent(item.learning.accuracyPercent)}
                        </div>
                        <div className="text-[11px] text-text-muted">
                          {item.learning.completedRuns} lượt hoàn thành
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleOpenDetail(item)}
                        className="gap-1.5 text-xs h-8"
                      >
                        <Eye aria-hidden className="size-3.5" />
                        <span>Xem</span>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card Layout (< 768px) */}
          <div className="md:hidden space-y-3">
            {items.map((item) => (
              <Card
                key={item.student.id}
                className="p-4 rounded-xl border border-border/80 bg-surface space-y-3 shadow-2xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-foreground">
                    {item.student.displayName}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => handleOpenDetail(item)}
                    className="gap-1.5 text-xs h-8"
                  >
                    <Eye aria-hidden className="size-3.5" />
                    <span>Chi tiết</span>
                  </Button>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-1 border-t border-border/40 text-center text-xs">
                  <div className="space-y-0.5">
                    <div className="text-[10px] text-text-muted uppercase font-medium">
                      Bài tập
                    </div>
                    <div className="font-semibold text-foreground">
                      {formatPercent(item.assignments.completionPercent)}
                    </div>
                    <div className="text-[10px] text-text-muted">
                      {item.assignments.completed}/{item.assignments.recipients}
                    </div>
                  </div>

                  <div className="space-y-0.5">
                    <div className="text-[10px] text-text-muted uppercase font-medium">
                      Chuyên cần
                    </div>
                    <div className="font-semibold text-foreground">
                      {formatPercent(item.attendance.attendancePercent)}
                    </div>
                    <div className="text-[10px] text-text-muted">
                      {item.attendance.present}/{item.attendance.opportunities}
                    </div>
                  </div>

                  <div className="space-y-0.5">
                    <div className="text-[10px] text-text-muted uppercase font-medium">
                      Học tập
                    </div>
                    <div className="font-semibold text-foreground">
                      {formatPercent(item.learning.accuracyPercent)}
                    </div>
                    <div className="text-[10px] text-text-muted">
                      {item.learning.completedRuns} lượt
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

      {/* Student Drilldown Dialog */}
      <StudentReportDetailDialog
        classroomId={classroomId}
        studentId={selectedStudent?.student.id ?? null}
        studentName={selectedStudent?.student.displayName}
        periodQuery={periodQuery}
        open={detailOpen}
        onOpenChange={setDetailOpen}
      />
    </div>
  );
}
