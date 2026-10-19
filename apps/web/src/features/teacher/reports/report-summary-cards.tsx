'use client';

import type { ReportSummaryView } from '@/lib/types';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Users,
  ClipboardList,
  CalendarCheck,
  GraduationCap,
  Clock,
  HelpCircle,
} from 'lucide-react';
import { formatDateTime, formatPercent } from './report-utils';

interface ReportSummaryCardsProps {
  summary: ReportSummaryView;
  isClassroomScoped?: boolean;
}

export function ReportSummaryCards({
  summary,
  isClassroomScoped,
}: ReportSummaryCardsProps) {
  const { assignments, attendance, learning, selfStudy, period } = summary;

  return (
    <div className="space-y-4">
      {/* 4 Primary Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Roster */}
        <Card className="rounded-2xl border border-border/80 bg-surface p-4 shadow-card flex flex-col justify-between">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-text-muted">
                {isClassroomScoped ? 'Sĩ số lớp học' : 'Học viên & Lớp học'}
              </span>
              <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Users aria-hidden className="size-4" />
              </span>
            </div>
            <div>
              <div className="text-2xl font-black text-foreground">
                {summary.learnerCount}
              </div>
              <p className="text-xs text-text-muted">Học viên đang hoạt động</p>
            </div>
          </div>
          <div className="pt-3 border-t border-border/40 text-[11px] text-text-muted">
            {!isClassroomScoped ? (
              <span>Thuộc {summary.classroomCount} lớp học đang phụ trách</span>
            ) : (
              <span>Thành viên chính thức của lớp học</span>
            )}
          </div>
        </Card>

        {/* Card 2: Assignments */}
        <Card className="rounded-2xl border border-border/80 bg-surface p-4 shadow-card flex flex-col justify-between">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-text-muted">
                Bài tập được giao
              </span>
              <span className="flex size-7 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600">
                <ClipboardList aria-hidden className="size-4" />
              </span>
            </div>
            <div>
              <div className="text-2xl font-black text-foreground">
                {formatPercent(assignments.completionPercent)}
              </div>
              <p className="text-xs text-text-muted">
                Tỷ lệ hoàn thành ({assignments.completed}/
                {assignments.recipients} lượt)
              </p>
            </div>
          </div>
          <div className="pt-3 border-t border-border/40 flex items-center justify-between text-[11px]">
            <span className="text-amber-600 font-medium">
              Quá hạn: {assignments.overdue} lượt
            </span>
            <span className="text-text-muted">
              Điểm TB: {formatPercent(assignments.averageBestPercent)}
            </span>
          </div>
        </Card>

        {/* Card 3: Attendance */}
        <Card className="rounded-2xl border border-border/80 bg-surface p-4 shadow-card flex flex-col justify-between">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-text-muted">
                Tỷ lệ hiện diện
              </span>
              <span className="flex size-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600">
                <CalendarCheck aria-hidden className="size-4" />
              </span>
            </div>
            <div>
              <div className="text-2xl font-black text-foreground">
                {formatPercent(attendance.attendancePercent)}
              </div>
              <p className="text-xs text-text-muted">
                Tính từ {attendance.sessions} buổi ({attendance.opportunities}{' '}
                lượt điểm danh)
              </p>
            </div>
          </div>
          <div className="pt-3 border-t border-border/40 flex items-center gap-1.5 flex-wrap text-[10px]">
            <Badge
              variant="outline"
              className="text-emerald-700 bg-emerald-50 border-emerald-200"
            >
              Có mặt: {attendance.present}
            </Badge>
            <Badge
              variant="outline"
              className="text-amber-700 bg-amber-50 border-amber-200"
            >
              Muộn: {attendance.late}
            </Badge>
            <Badge
              variant="outline"
              className="text-destructive bg-destructive/5 border-destructive/20"
            >
              Vắng: {attendance.absent}
            </Badge>
            {attendance.unmarked > 0 && (
              <Badge
                variant="secondary"
                className="text-text-muted text-[10px]"
              >
                Chưa đánh dấu: {attendance.unmarked}
              </Badge>
            )}
          </div>
        </Card>

        {/* Card 4: Learning Activity */}
        <Card className="rounded-2xl border border-border/80 bg-surface p-4 shadow-card flex flex-col justify-between">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-text-muted">
                Độ chính xác luyện tập
              </span>
              <span className="flex size-7 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600">
                <GraduationCap aria-hidden className="size-4" />
              </span>
            </div>
            <div>
              <div className="text-2xl font-black text-foreground">
                {formatPercent(learning.accuracyPercent)}
              </div>
              <p className="text-xs text-text-muted">
                {learning.completedRuns}/{learning.startedRuns} lượt hoàn thành
              </p>
            </div>
          </div>
          <div className="pt-3 border-t border-border/40 text-[11px] text-text-muted">
            <span>
              Tổng điểm: {learning.totalScore ?? '—'} /{' '}
              {learning.maxScore ?? '—'} ({learning.scoredRuns} lượt chấm)
            </span>
          </div>
        </Card>
      </div>

      {/* Self-Study Unavailable Info Banner */}
      {selfStudy.availability === 'UNAVAILABLE' && (
        <div className="rounded-xl border border-border/60 bg-muted/30 p-3 text-xs text-text-muted flex items-start gap-2.5">
          <HelpCircle
            aria-hidden
            className="size-4 text-text-muted/80 mt-0.5 shrink-0"
          />
          <div className="space-y-0.5">
            <span className="font-semibold text-foreground">
              Thông tin về hoạt động tự học (Self-Study):
            </span>
            <p>
              Hoạt động tự học cá nhân của học viên ngoài bài tập được giao
              không thuộc phạm vi lớp học cụ thể, do đó không được tổng hợp vào
              báo cáo lớp học này.
            </p>
          </div>
        </div>
      )}

      {/* Time window metadata */}
      <div className="flex items-center justify-between flex-wrap gap-2 text-[11px] text-text-muted px-1">
        <span className="flex items-center gap-1.5">
          <Clock aria-hidden className="size-3 text-primary/70" />
          Khung thời gian UTC: {formatDateTime(period.from)} →{' '}
          {formatDateTime(period.toExclusive)}
        </span>
        <span>Thời điểm chốt số liệu: {formatDateTime(period.asOf)} UTC</span>
      </div>
    </div>
  );
}
