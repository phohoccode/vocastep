'use client';

import { useCallback, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { api, ApiClientError } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';
import type { ReportPeriodQuery } from '@/lib/types';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  User,
  ClipboardList,
  CalendarCheck,
  GraduationCap,
  Clock,
  RotateCcw,
  AlertCircle,
} from 'lucide-react';
import { formatDateTime, formatPercent } from './report-utils';

interface StudentReportDetailDialogProps {
  classroomId: string;
  studentId: string | null;
  studentName?: string;
  periodQuery: ReportPeriodQuery;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function StudentReportDetailDialog({
  classroomId,
  studentId,
  studentName,
  periodQuery,
  open,
  onOpenChange,
}: StudentReportDetailDialogProps) {
  const { session } = useAuth();
  const [retryKey, setRetryKey] = useState(0);

  const loadDetail = useCallback(() => {
    if (!studentId) return Promise.resolve(null);
    return session.authenticated(async (token) => {
      const res = await api.classroomReportStudentDetail(
        token,
        classroomId,
        studentId,
        periodQuery,
      );
      return res.data;
    });
  }, [session, classroomId, studentId, periodQuery]);

  const resource = useResource(
    loadDetail,
    `report:student:${classroomId}:${studentId}:${periodQuery.from ?? ''}:${periodQuery.to ?? ''}:${retryKey}`,
  );

  const report = resource.data;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <User aria-hidden className="size-4" />
            </span>
            <DialogTitle className="text-lg font-bold">
              Báo cáo tiến độ:{' '}
              {studentName ?? report?.student.displayName ?? 'Học viên'}
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-text-muted">
            Chi tiết kết quả học tập, bài tập được giao và chuyên cần trong kỳ
            báo cáo.
          </DialogDescription>
        </DialogHeader>

        {resource.loading ? (
          <div className="space-y-3 py-4">
            <Skeleton className="h-20 w-full rounded-xl" />
            <Skeleton className="h-24 w-full rounded-xl" />
            <Skeleton className="h-20 w-full rounded-xl" />
          </div>
        ) : resource.error ? (
          <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-4 text-center space-y-2 my-2">
            <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-destructive">
              <AlertCircle aria-hidden className="size-4" />
              <span>Không thể tải chi tiết báo cáo học viên</span>
            </div>
            <p className="text-xs text-text-muted">
              {resource.error instanceof ApiClientError
                ? resource.error.message
                : 'Lỗi kết nối tới máy chủ.'}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setRetryKey((k) => k + 1)}
              className="gap-1.5 text-xs h-8"
            >
              <RotateCcw aria-hidden className="size-3" />
              <span>Thử lại</span>
            </Button>
          </div>
        ) : report ? (
          <div className="space-y-4 pt-2">
            {/* Section 1: Assignments */}
            <Card className="p-4 rounded-xl border border-border/80 bg-surface space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs font-bold text-foreground">
                  <ClipboardList aria-hidden className="size-4 text-blue-600" />
                  Bài tập được giao
                </span>
                <Badge variant="secondary" className="text-xs">
                  Hoàn thành:{' '}
                  {formatPercent(report.assignments.completionPercent)}
                </Badge>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                <div className="p-2 rounded-lg bg-muted/40">
                  <div className="font-bold text-foreground">
                    {report.assignments.recipients}
                  </div>
                  <div className="text-[11px] text-text-muted">Được giao</div>
                </div>
                <div className="p-2 rounded-lg bg-muted/40">
                  <div className="font-bold text-emerald-600">
                    {report.assignments.completed}
                  </div>
                  <div className="text-[11px] text-text-muted">Đã nộp</div>
                </div>
                <div className="p-2 rounded-lg bg-muted/40">
                  <div className="font-bold text-amber-600">
                    {report.assignments.overdue}
                  </div>
                  <div className="text-[11px] text-text-muted">Quá hạn</div>
                </div>
                <div className="p-2 rounded-lg bg-muted/40">
                  <div className="font-bold text-foreground">
                    {formatPercent(report.assignments.averageBestPercent)}
                  </div>
                  <div className="text-[11px] text-text-muted">Điểm TB</div>
                </div>
              </div>
            </Card>

            {/* Section 2: Attendance */}
            <Card className="p-4 rounded-xl border border-border/80 bg-surface space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs font-bold text-foreground">
                  <CalendarCheck
                    aria-hidden
                    className="size-4 text-emerald-600"
                  />
                  Chuyên cần & Điểm danh
                </span>
                <Badge variant="secondary" className="text-xs">
                  Hiện diện:{' '}
                  {formatPercent(report.attendance.attendancePercent)}
                </Badge>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center text-xs">
                <div className="p-2 rounded-lg bg-muted/40">
                  <div className="font-bold text-foreground">
                    {report.attendance.opportunities}
                  </div>
                  <div className="text-[11px] text-text-muted">
                    Buổi áp dụng
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-emerald-50 text-emerald-800">
                  <div className="font-bold">{report.attendance.present}</div>
                  <div className="text-[11px]">Có mặt</div>
                </div>
                <div className="p-2 rounded-lg bg-amber-50 text-amber-800">
                  <div className="font-bold">{report.attendance.late}</div>
                  <div className="text-[11px]">Muộn</div>
                </div>
                <div className="p-2 rounded-lg bg-destructive/10 text-destructive">
                  <div className="font-bold">{report.attendance.absent}</div>
                  <div className="text-[11px]">Vắng</div>
                </div>
                <div className="p-2 rounded-lg bg-muted/40 text-text-muted">
                  <div className="font-bold">{report.attendance.unmarked}</div>
                  <div className="text-[11px]">Chưa điểm</div>
                </div>
              </div>
            </Card>

            {/* Section 3: Learning Activity */}
            <Card className="p-4 rounded-xl border border-border/80 bg-surface space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-xs font-bold text-foreground">
                  <GraduationCap
                    aria-hidden
                    className="size-4 text-indigo-600"
                  />
                  Kết quả luyện tập từ vựng
                </span>
                <Badge variant="secondary" className="text-xs">
                  Chính xác: {formatPercent(report.learning.accuracyPercent)}
                </Badge>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="p-2 rounded-lg bg-muted/40">
                  <div className="font-bold text-foreground">
                    {report.learning.completedRuns}/
                    {report.learning.startedRuns}
                  </div>
                  <div className="text-[11px] text-text-muted">
                    Lượt hoàn thành
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-muted/40">
                  <div className="font-bold text-foreground">
                    {report.learning.scoredRuns}
                  </div>
                  <div className="text-[11px] text-text-muted">
                    Lượt chấm điểm
                  </div>
                </div>
                <div className="p-2 rounded-lg bg-muted/40">
                  <div className="font-bold text-foreground">
                    {report.learning.totalScore ?? '—'} /{' '}
                    {report.learning.maxScore ?? '—'}
                  </div>
                  <div className="text-[11px] text-text-muted">Tổng điểm</div>
                </div>
              </div>
            </Card>

            {/* Window info */}
            <div className="text-[11px] text-text-muted flex items-center gap-1.5 px-1">
              <Clock aria-hidden className="size-3" />
              <span>
                Thời điểm chốt: {formatDateTime(report.period.asOf)} UTC
              </span>
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
