import Link from 'next/link';
import { Suspense } from 'react';
import { Loading } from '@/components/ui';

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto min-h-screen max-w-6xl px-5 sm:px-8">
      <header className="border-b border-border py-5">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-3 text-xl font-bold"
        >
          <span
            aria-hidden
            className="flex size-10 items-center justify-center rounded-control bg-primary text-white"
          >
            V
          </span>
          VocaStep
        </Link>
      </header>
      <main id="main-content" className="py-10 sm:py-16">
        <Suspense fallback={<Loading />}>
          <section className="mx-auto max-w-xl rounded-panel border border-border bg-surface p-6 shadow-sm sm:p-10">
            {children}
          </section>
        </Suspense>
      </main>
    </div>
  );
}
