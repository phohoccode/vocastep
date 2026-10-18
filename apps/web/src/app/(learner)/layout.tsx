import { Suspense } from 'react';
import { LearnerShell } from '@/components/learner-shell';
import { Loading } from '@/components/ui';

export default function LearnerLayout({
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
      <LearnerShell>{children}</LearnerShell>
    </Suspense>
  );
}
