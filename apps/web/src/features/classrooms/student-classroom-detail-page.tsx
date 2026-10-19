'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/components/auth-provider';
import { api } from '@/lib/api-client';
import { useResource } from '@/lib/use-resource';
import { Badge } from '@/components/ui/badge';
import { ErrorNotice } from '@/components/ui';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Archive,
  GraduationCap,
  BookOpen,
  LayoutDashboard,
  Users,
} from 'lucide-react';

interface StudentClassroomDetailPageProps {
  classroomId: string;
}

export function StudentClassroomDetailPage({
  classroomId,
}: StudentClassroomDetailPageProps) {
  const { session } = useAuth();
  const [refreshKey] = useState(0);

  function formatDate(iso: string | null | undefined): string {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      if (!Number.isFinite(d.getTime())) return '—';
      return new Intl.DateTimeFormat('vi-VN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(d);
    } catch {
      return '—';
    }
  }

  const load = useCallback(() => {
    return session.authenticated(async (token) => {
      const res = await api.studentClassroomDetail(token, classroomId);
      return res.data;
    });
  }, [session, classroomId]);

  const resource = useResource(
    load,
    `student:classroom:${classroomId}:${refreshKey}`,
  );

  const membership = resource.data;

  if (resource.loading && !membership) {
    return (
      <div className="space-y-6">
        <div>
          <Link
            href="/classrooms"
            className="inline-flex items-center gap-1.5 text-xs text-text-muted hover:text-foreground"
          >
            <ArrowLeft aria-hidden className="size-4" />
            <span>Quay lại danh sách lớp học</span>
          </Link>
        </div>
        <div className="h-48 rounded-2xl border border-border/80 bg-muted/20 animate-pulse" />
      </div>
    );
  }

  if (resource.error && !membership) {
    return (
      <div className="space-y-6">
        <Link
          href="/classrooms"
          className="inline-flex items-center gap-1.5 text-xs text-text-muted hover:text-foreground"
        >
          <ArrowLeft aria-hidden className="size-4" />
          <span>Quay lại danh sách lớp học</span>
        </Link>
        <ErrorNotice error={resource.error} onRetry={resource.retry} />
      </div>
    );
  }

  if (!membership) return null;

  const { classroom } = membership;
  const isArchived = classroom.status === 'ARCHIVED';

  return (
    <div className="space-y-6">
      {/* Top back navigation */}
      <div>
        <Link
          href="/classrooms"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted hover:text-foreground transition-colors"
        >
          <ArrowLeft aria-hidden className="size-3.5" />
          <span>Quay lại danh sách lớp học của tôi</span>
        </Link>
      </div>

      {/* Classroom Hero Card */}
      <div className="rounded-2xl border border-border/80 bg-surface p-6 sm:p-8 shadow-card space-y-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {isArchived ? (
              <Badge
                variant="outline"
                className="border-border bg-muted/50 text-text-muted text-xs font-semibold"
              >
                <Archive aria-hidden className="mr-1 size-3.5" />
                Lớp học đã lưu trữ
              </Badge>
            ) : (
              <Badge
                variant="outline"
                className="border-success/30 bg-success/10 text-success text-xs font-semibold"
              >
                <CheckCircle2 aria-hidden className="mr-1 size-3.5" />
                Đang hoạt động
              </Badge>
            )}

            {classroom.targetCefrLevel ? (
              <Badge
                variant="secondary"
                className="bg-primary/10 text-primary text-xs font-bold"
              >
                <GraduationCap aria-hidden className="mr-1 size-3.5" />
                Mục tiêu CEFR: {classroom.targetCefrLevel}
              </Badge>
            ) : (
              <span className="text-xs text-text-muted">Đa trình độ</span>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
            {classroom.name}
          </h1>

          <p className="text-sm text-text-muted leading-relaxed max-w-2xl">
            {classroom.description ||
              'Chưa có thông tin giới thiệu chi tiết cho lớp học này.'}
          </p>
        </div>

        {isArchived && (
          <div className="rounded-xl border border-border/80 bg-muted/40 p-4 text-xs text-text-muted leading-relaxed">
            Lớp học này đã hoàn thành và được giáo viên chuyển sang trạng thái{' '}
            <strong>Lưu trữ</strong>. Bạn vẫn có thể tiếp tục học tập và ôn lại
            từ vựng cá nhân theo mục tiêu CEFR của lớp.
          </div>
        )}

        <div className="pt-4 border-t border-border/60 flex flex-wrap items-center gap-4 sm:gap-6 text-xs text-text-muted">
          <span className="flex items-center gap-1.5 font-medium text-foreground">
            <Users aria-hidden className="size-3.5 text-primary" />
            Đã gia nhập thành viên
          </span>
          <span className="flex items-center gap-1.5">
            <Calendar aria-hidden className="size-3.5" />
            Ngày tham gia: {formatDate(membership.joinedAt)}
          </span>
        </div>
      </div>

      {/* Learning Action Shortcuts */}
      <div className="space-y-3 pt-2">
        <h2 className="text-sm font-semibold text-text-muted uppercase tracking-wider">
          Lối tắt học tập
        </h2>

        <div className="grid gap-3 sm:grid-cols-2">
          <Link
            href="/topics"
            className="flex items-center justify-between rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs hover:border-primary/40 hover:shadow-xs transition-all group"
          >
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary group-hover:scale-105 transition-transform">
                <BookOpen aria-hidden className="size-5" />
              </span>
              <div>
                <p className="font-bold text-sm text-foreground">
                  Thư viện chủ đề từ vựng
                </p>
                <p className="text-xs text-text-muted">
                  {classroom.targetCefrLevel
                    ? `Luyện tập các chủ đề cấp độ ${classroom.targetCefrLevel}`
                    : 'Khám phá tất cả các chủ đề trên VocaStep'}
                </p>
              </div>
            </div>
            <span className="text-xs text-primary font-semibold group-hover:translate-x-0.5 transition-transform">
              Khám phá →
            </span>
          </Link>

          <Link
            href="/dashboard"
            className="flex items-center justify-between rounded-2xl border border-border/80 bg-surface p-4 shadow-2xs hover:border-primary/40 hover:shadow-xs transition-all group"
          >
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-accent-soft text-accent group-hover:scale-105 transition-transform">
                <LayoutDashboard aria-hidden className="size-5" />
              </span>
              <div>
                <p className="font-bold text-sm text-foreground">
                  Bảng tổng quan học tập
                </p>
                <p className="text-xs text-text-muted">
                  Theo dõi tiến độ, phiên học gần đây và từ cần ôn tập
                </p>
              </div>
            </div>
            <span className="text-xs text-accent font-semibold group-hover:translate-x-0.5 transition-transform">
              Xem tiến độ →
            </span>
          </Link>
        </div>
      </div>
    </div>
  );
}
