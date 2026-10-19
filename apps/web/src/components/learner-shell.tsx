'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from './auth-provider';
import { Loading, secondaryButton } from './ui';

export function LearnerShell({ children }: { children: React.ReactNode }) {
  const { status, user, logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();

  useEffect(() => {
    if (status === 'anonymous') {
      const next = pathname + (search.size ? `?${search}` : '');
      router.replace(`/login?next=${encodeURIComponent(next)}`);
    }
  }, [status, pathname, search, router]);

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    await logout();
    router.replace('/login');
    setSigningOut(false);
  }

  return (
    <div className="mx-auto min-h-screen max-w-6xl px-5 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border py-5">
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
        {status === 'authenticated' && (
          <nav
            aria-label="Điều hướng học viên"
            className="flex flex-wrap items-center gap-4 text-sm"
          >
            <Link
              href="/levels"
              className="inline-flex min-h-11 items-center text-primary"
            >
              Trình độ
            </Link>
            <Link
              href="/topics"
              className="inline-flex min-h-11 items-center text-primary"
            >
              Chủ đề
            </Link>
            <button
              type="button"
              className={secondaryButton}
              onClick={signOut}
              disabled={signingOut}
            >
              {signingOut ? 'Đang đăng xuất…' : 'Đăng xuất'}
            </button>
            {user.role === 'ADMIN' && (
              <Link
                href="/admin/content"
                className="inline-flex min-h-11 items-center text-primary"
              >
                Content Studio
              </Link>
            )}
          </nav>
        )}
      </header>
      <main id="main-content" className="py-8 sm:py-12">
        {status === 'authenticated' ? (
          <>
            <p className="mb-6 break-words text-sm text-text-muted">
              Xin chào, {user.displayName}
            </p>
            {children}
          </>
        ) : (
          <Loading>Đang kiểm tra phiên đăng nhập…</Loading>
        )}
      </main>
      <footer className="border-t border-border py-6 text-sm text-text-muted">
        VocaStep · A Vocabulary Learning Platform
      </footer>
    </div>
  );
}
