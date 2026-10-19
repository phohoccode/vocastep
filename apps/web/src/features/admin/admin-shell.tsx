'use client';

import { Card } from '@/components/ui/card';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Brand } from '@/components/brand';
import { AppNavigation } from '@/components/app-navigation';
import { ShieldCheck } from 'lucide-react';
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
        <Brand />
        {status === 'authenticated' && (
          <AppNavigation
            admin
            isAdmin={user.role === 'ADMIN'}
            name={user.displayName}
            busy={leaving}
            onLogout={() => {
              setLeaving(true);
              void logout().then(() => router.replace('/login'));
            }}
          />
        )}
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
          <Card asChild>
            <section className="rounded-panel border bg-surface p-6">
              <ShieldCheck aria-hidden className="mb-4 text-primary" />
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
          </Card>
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
