'use client';

import { Card } from '@/components/ui/card';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Brand } from '@/components/brand';
import { AppNavigation } from '@/components/app-navigation';
import { ShieldAlert } from 'lucide-react';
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
    <div className="flex min-h-screen flex-col bg-background selection:bg-primary/10 selection:text-primary">
      {/* Studio Header */}
      <header className="sticky top-0 z-40 w-full border-b border-border/60 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3 shrink-0">
            <Brand />
            <span className="hidden rounded-full border border-primary/20 bg-primary/10 px-2.5 py-0.5 text-xs font-bold tracking-wider text-primary sm:inline-block">
              STUDIO
            </span>
          </div>
          {status === 'authenticated' && (
            <AppNavigation
              admin
              role={user.role}
              isAdmin={user.role === 'ADMIN'}
              name={user.displayName}
              busy={leaving}
              onLogout={() => {
                setLeaving(true);
                void logout().then(() => router.replace('/login'));
              }}
            />
          )}
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-6xl min-w-0 flex-1 px-5 py-8 sm:px-8 sm:py-10"
      >
        {status === 'loading' ? (
          <Loading>Đang xác minh quyền truy cập…</Loading>
        ) : status === 'anonymous' ? (
          error ? (
            <div className="mx-auto max-w-lg space-y-4 py-8">
              <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
                Không thể xác minh phiên
              </h1>
              <ErrorNotice error={error} auth />
              <Link
                className={secondaryButton}
                href={`/login?next=${encodeURIComponent(path)}`}
              >
                Đăng nhập
              </Link>
            </div>
          ) : (
            <Loading>Đang chuyển đến đăng nhập…</Loading>
          )
        ) : user.role !== 'ADMIN' ? (
          <Card asChild>
            <section className="mx-auto max-w-lg space-y-4 rounded-2xl border border-border/80 bg-surface p-8 text-center shadow-card">
              <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive mb-2">
                <ShieldAlert aria-hidden className="size-7" />
              </span>
              <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
                403 — Không có quyền truy cập
              </h1>
              <p className="text-sm text-text-muted leading-relaxed">
                Content Studio chỉ dành cho quản trị viên được cấp quyền.
              </p>
              <div className="pt-2">
                <Link href="/levels" className={secondaryButton}>
                  Trở về học tập
                </Link>
              </div>
            </section>
          </Card>
        ) : (
          children
        )}
      </main>

      <footer className="border-t border-border/60 bg-surface/50 py-6 text-sm text-text-muted">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-5 text-center sm:flex-row sm:px-8 sm:text-left">
          <p className="text-xs font-medium text-foreground">
            VocaStep · Content Studio
          </p>
          <p className="text-xs text-text-muted">
            Quản trị nội dung chủ đề, từ vựng và duyệt tài nguyên media.
          </p>
        </div>
      </footer>
    </div>
  );
}
