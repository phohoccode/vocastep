import { Suspense } from 'react';
import type { Metadata } from 'next';
import { TeacherReportsPage } from '@/features/teacher/reports/teacher-reports-page';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = {
  title: 'Báo cáo & Thống kê — VocaStep',
  description:
    'Báo cáo tiến độ học tập, bài tập và chuyên cần của học viên dành cho giáo viên trên VocaStep.',
};

function ReportsLoadingFallback() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-60" />
        <Skeleton className="h-4 w-96" />
      </div>
      <Card className="p-6 rounded-2xl border border-border/80 bg-surface">
        <Skeleton className="h-10 w-full" />
      </Card>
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
  );
}

export default function TeacherReportsRoute() {
  return (
    <Suspense fallback={<ReportsLoadingFallback />}>
      <TeacherReportsPage />
    </Suspense>
  );
}
