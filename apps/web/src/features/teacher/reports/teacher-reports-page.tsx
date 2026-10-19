'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import { api, ApiClientError } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';
import type { ClassroomTeacherView, ReportSummaryView } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { NativeSelect } from '@/components/ui/native-select';
import {
  BarChart3,
  Users,
  RotateCcw,
  AlertCircle,
  FileSpreadsheet,
  Layers,
  GraduationCap,
  ClipboardList,
  CalendarCheck,
  ChevronRight,
} from 'lucide-react';
import { PeriodFilter, type PeriodFilterValue } from './period-filter';
import { ReportSummaryCards } from './report-summary-cards';
import { StudentReportsTable } from './student-reports-table';
import { AssignmentReportsTable } from './assignment-reports-table';
import { AttendanceReportsTable } from './attendance-reports-table';
import { LearningReportsTable } from './learning-reports-table';

type ReportTab =
  'summary' | 'students' | 'assignments' | 'attendance' | 'learning';

export function TeacherReportsPage() {
  const { session } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();

  // Read initial params
  const paramClassroomId = searchParams.get('classroomId') || '';
  const paramFrom = searchParams.get('from') || '';
  const paramTo = searchParams.get('to') || '';
  const paramTab = (searchParams.get('tab') as ReportTab) || 'summary';

  const [selectedClassroomId, setSelectedClassroomId] =
    useState<string>(paramClassroomId);
  const [period, setPeriod] = useState<PeriodFilterValue>({
    from: paramFrom || undefined,
    to: paramTo || undefined,
  });
  const [activeTab, setActiveTab] = useState<ReportTab>(paramTab);
  const [refreshKey, setRefreshKey] = useState(0);

  // Sync state with URL params
  const updateUrl = useCallback(
    (
      newClassroomId: string,
      newPeriod: PeriodFilterValue,
      newTab: ReportTab,
    ) => {
      const p = new URLSearchParams();
      if (newClassroomId) p.set('classroomId', newClassroomId);
      if (newPeriod.from) p.set('from', newPeriod.from);
      if (newPeriod.to) p.set('to', newPeriod.to);
      if (newClassroomId && newTab !== 'summary') p.set('tab', newTab);
      const qs = p.toString();
      router.replace(`/teacher/reports${qs ? `?${qs}` : ''}`);
    },
    [router],
  );

  // Fetch teacher's active classrooms
  const loadClassrooms = useCallback(() => {
    return session.authenticated(async (token) => {
      const res = await api.teacherClassrooms(token, {
        status: 'ACTIVE',
        page: 1,
        limit: 50,
      });
      return res.data;
    });
  }, [session]);

  const classroomsResource = useResource(
    loadClassrooms,
    `teacher:reports:classrooms:${refreshKey}`,
  );

  const classrooms: ClassroomTeacherView[] = classroomsResource.data ?? [];

  // Fetch overview or classroom-specific summary
  const loadSummary = useCallback(() => {
    return session.authenticated(async (token) => {
      if (selectedClassroomId) {
        const res = await api.classroomReportSummary(
          token,
          selectedClassroomId,
          period,
        );
        return res.data;
      } else {
        const res = await api.teacherReportOverview(token, {
          classroomId: undefined,
          from: period.from,
          to: period.to,
        });
        return res.data;
      }
    });
  }, [session, selectedClassroomId, period]);

  const summaryResource = useResource(
    loadSummary,
    `teacher:reports:summary:c${selectedClassroomId}:f${period.from ?? ''}:t${period.to ?? ''}:${refreshKey}`,
  );

  const summary: ReportSummaryView | null = summaryResource.data ?? null;

  const handleClassroomChange = (cid: string) => {
    setSelectedClassroomId(cid);
    // If resetting to all classes, reset tab to summary
    const nextTab = cid ? activeTab : 'summary';
    setActiveTab(nextTab);
    updateUrl(cid, period, nextTab);
  };

  const handlePeriodChange = (newPeriod: PeriodFilterValue) => {
    setPeriod(newPeriod);
    updateUrl(selectedClassroomId, newPeriod, activeTab);
  };

  const handleTabChange = (tab: ReportTab) => {
    setActiveTab(tab);
    updateUrl(selectedClassroomId, period, tab);
  };

  // Selected classroom object
  const currentClassroom = classrooms.find((c) => c.id === selectedClassroomId);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <BarChart3 aria-hidden className="size-5" />
            </span>
            <h1 className="text-2xl font-black tracking-tight text-foreground">
              Báo cáo & Thống kê
            </h1>
          </div>
          <p className="text-xs text-text-muted">
            Theo dõi tiến độ học tập, tỷ lệ hoàn thành bài tập và chuyên cần của
            học viên theo thời gian thực.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            asChild
            size="sm"
            variant="outline"
            className="gap-1.5 text-xs"
          >
            <Link href="/teacher/classrooms">
              <Users aria-hidden className="size-3.5" />
              <span>Xem lớp học</span>
            </Link>
          </Button>
        </div>
      </div>

      {/* Scope Controls Bar (Classroom selector + CSV Note) */}
      <Card className="rounded-2xl border border-border/80 bg-surface p-4 shadow-card space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap flex-1">
            <label
              htmlFor="classroom-report-select"
              className="text-xs font-semibold text-foreground shrink-0"
            >
              Chọn phạm vi:
            </label>
            <div className="w-full sm:w-72">
              <NativeSelect
                id="classroom-report-select"
                value={selectedClassroomId}
                onChange={(e) => handleClassroomChange(e.target.value)}
                disabled={classroomsResource.loading}
                className="h-9 text-xs"
              >
                <option value="">Tất cả lớp học (Tổng quan chung)</option>
                {classrooms.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.targetCefrLevel ? `(${c.targetCefrLevel})` : ''}
                  </option>
                ))}
              </NativeSelect>
            </div>

            {selectedClassroomId && currentClassroom && (
              <Badge variant="secondary" className="text-xs">
                Mục tiêu: {currentClassroom.targetCefrLevel ?? 'Đa trình độ'}
              </Badge>
            )}
          </div>

          {/* Export note (Codex API does not support CSV export) */}
          <div className="flex items-center gap-2 text-xs text-text-muted bg-muted/30 px-3 py-1.5 rounded-xl border border-border/40">
            <FileSpreadsheet
              aria-hidden
              className="size-3.5 text-text-muted/80 shrink-0"
            />
            <span>Xuất CSV: Máy chủ chưa hỗ trợ (xem trực tiếp)</span>
          </div>
        </div>
      </Card>

      {/* Period Filter Component */}
      <PeriodFilter
        value={period}
        onChange={handlePeriodChange}
        disabled={summaryResource.loading}
      />

      {/* Error / Unauthorized / Forbidden States */}
      {summaryResource.error ? (
        <Card className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-center space-y-3 shadow-card">
          <div className="flex items-center justify-center gap-2 text-destructive text-sm font-semibold">
            <AlertCircle aria-hidden className="size-4" />
            <span>Không thể tải dữ liệu báo cáo</span>
          </div>
          <p className="text-xs text-text-muted max-w-md mx-auto">
            {summaryResource.error instanceof ApiClientError
              ? summaryResource.error.status === 403
                ? 'Tài khoản của bạn không có quyền truy cập báo cáo giáo viên. Vui lòng kiểm tra lại quyền hạn.'
                : summaryResource.error.status === 404
                  ? 'Không tìm thấy lớp học hoặc lớp học đã bị lưu trữ/xóa.'
                  : summaryResource.error.message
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
      ) : summaryResource.loading && !summary ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <Card
                key={i}
                className="p-4 rounded-xl border border-border/60 bg-surface space-y-2"
              >
                <Skeleton className="h-5 w-28" />
                <Skeleton className="h-8 w-16" />
                <Skeleton className="h-4 w-40" />
              </Card>
            ))}
          </div>
        </div>
      ) : summary ? (
        <div className="space-y-6">
          {/* If specific classroom is selected, show Tabs for drilldown */}
          {selectedClassroomId ? (
            <div className="space-y-4">
              {/* Tab Navigation */}
              <div
                role="tablist"
                aria-label="Chọn phần xem báo cáo lớp học"
                className="flex items-center gap-1 rounded-xl bg-muted/60 p-1 border border-border/50 text-xs overflow-x-auto"
              >
                {(
                  [
                    { key: 'summary', label: 'Tổng quan lớp', icon: Layers },
                    { key: 'students', label: 'Học viên', icon: Users },
                    {
                      key: 'assignments',
                      label: 'Bài tập',
                      icon: ClipboardList,
                    },
                    {
                      key: 'attendance',
                      label: 'Điểm danh',
                      icon: CalendarCheck,
                    },
                    {
                      key: 'learning',
                      label: 'Hoạt động học tập',
                      icon: GraduationCap,
                    },
                  ] as const
                ).map((tab) => {
                  const active = activeTab === tab.key;
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.key}
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleTabChange(tab.key)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all shrink-0 ${
                        active
                          ? 'bg-surface text-primary font-semibold shadow-2xs'
                          : 'text-text-muted hover:text-foreground'
                      }`}
                    >
                      <Icon aria-hidden className="size-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Tab Content Panes */}
              {activeTab === 'summary' && (
                <ReportSummaryCards
                  summary={summary}
                  isClassroomScoped={true}
                />
              )}

              {activeTab === 'students' && (
                <StudentReportsTable
                  classroomId={selectedClassroomId}
                  periodQuery={period}
                />
              )}

              {activeTab === 'assignments' && (
                <AssignmentReportsTable
                  classroomId={selectedClassroomId}
                  periodQuery={period}
                />
              )}

              {activeTab === 'attendance' && (
                <AttendanceReportsTable
                  classroomId={selectedClassroomId}
                  periodQuery={period}
                />
              )}

              {activeTab === 'learning' && (
                <LearningReportsTable
                  classroomId={selectedClassroomId}
                  periodQuery={period}
                />
              )}
            </div>
          ) : (
            /* Overview mode (no specific classroom selected) */
            <div className="space-y-6">
              <ReportSummaryCards summary={summary} isClassroomScoped={false} />

              {/* Callout to select a specific class */}
              {classrooms.length > 0 && (
                <Card className="rounded-2xl border border-primary/20 bg-primary/5 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="space-y-1">
                    <h3 className="text-xs font-bold text-foreground">
                      Muốn xem chi tiết từng học viên hoặc bài tập?
                    </h3>
                    <p className="text-xs text-text-muted">
                      Chọn một lớp học cụ thể từ danh sách bên trên để khám phá
                      danh sách học viên, bài tập và hoạt động học tập chi tiết.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleClassroomChange(classrooms[0].id)}
                      className="gap-1.5 text-xs h-8"
                    >
                      <span>Xem lớp {classrooms[0].name}</span>
                      <ChevronRight aria-hidden className="size-3" />
                    </Button>
                  </div>
                </Card>
              )}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
