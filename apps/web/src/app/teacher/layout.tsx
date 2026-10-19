import { Suspense } from 'react';
import { TeacherShell } from '@/features/teacher/teacher-shell';
import { Loading } from '@/components/ui';

export default function TeacherLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <main id="main-content">
          <Loading />
        </main>
      }
    >
      <TeacherShell>{children}</TeacherShell>
    </Suspense>
  );
}
