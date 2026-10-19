'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import { ErrorNotice, Loading, secondaryButton } from '@/components/ui';

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { status, user, error, logout } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const search = useSearchParams();
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (status === 'anonymous' && !error)
      router.replace(
        `/login?next=${encodeURIComponent(path + (search.size ? `?${search}` : ''))}`,
      );
  }, [status, error, router, path, search]);
  return (
    <div className="mx-auto min-h-screen max-w-6xl px-5 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border py-5">
        <Link href="/" className="min-h-11 text-xl font-bold">
          VocaStep
        </Link>
        <nav
          aria-label="Điều hướng quản trị"
          className="flex flex-wrap items-center gap-4 text-sm"
        >
          <Link
            href="/levels"
            className="inline-flex min-h-11 items-center text-primary"
          >
            Học từ vựng
          </Link>
          {status === 'authenticated' && user.role === 'ADMIN' && (
            <>
              <Link
                href="/admin/content"
                aria-current={path === '/admin/content' ? 'page' : undefined}
                className="inline-flex min-h-11 items-center text-primary"
              >
                Chủ đề
              </Link>
              <Link
                href="/admin/content/entries"
                className="inline-flex min-h-11 items-center text-primary"
              >
                Từ & nghĩa
              </Link>
              <Link
                href="/admin/content/media"
                className="inline-flex min-h-11 items-center text-primary"
              >
                Media & duyệt
              </Link>
            </>
          )}
          {status === 'authenticated' && (
            <button
              className={secondaryButton}
              disabled={leaving}
              onClick={async () => {
                setLeaving(true);
                await logout();
                router.replace('/login');
              }}
            >
              Đăng xuất
            </button>
          )}
        </nav>
      </header>
      <main id="main-content" className="min-w-0 py-8 sm:py-12">
        {status === 'loading' ? (
          <Loading>Đang xác minh quyền truy cập…</Loading>
        ) : status === 'anonymous' ? (
          error ? (
            <>
              <h1 className="mb-4 text-2xl font-bold">
                Không thể xác minh phiên
              </h1>
              <ErrorNotice error={error} auth />
              <Link
                className={secondaryButton}
                href={`/login?next=${encodeURIComponent(path)}`}
              >
                Đăng nhập
              </Link>
            </>
          ) : (
            <Loading>Đang chuyển đến đăng nhập…</Loading>
          )
        ) : user.role !== 'ADMIN' ? (
          <section>
            <h1 className="text-2xl font-bold">
              403 — Không có quyền truy cập
            </h1>
            <p className="my-4">
              Content Studio chỉ dành cho quản trị viên được cấp quyền.
            </p>
            <Link href="/levels" className={secondaryButton}>
              Trở về học tập
            </Link>
          </section>
        ) : (
          children
        )}
      </main>
      <footer className="border-t border-border py-6 text-sm text-text-muted">
        VocaStep · Content Studio
      </footer>
    </div>
  );
}
