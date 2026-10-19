import { Suspense } from 'react';
import { AdminShell } from '@/features/admin/admin-shell';
import { Loading } from '@/components/ui';

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <main id="main-content">
          <Loading />
        </main>
      }
    >
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}
