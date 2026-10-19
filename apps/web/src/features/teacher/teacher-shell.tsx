'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import { Brand } from '@/components/brand';
import { AppNavigation } from '@/components/app-navigation';
import { Card } from '@/components/ui/card';
import { ErrorNotice, Loading, secondaryButton } from '@/components/ui';
import { ShieldAlert } from 'lucide-react';

export function TeacherShell({ children }: { children: React.ReactNode }) {
  const { status, user, error, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (status === 'anonymous' && !error) {
      const next = pathname + (search.size ? `?${search}` : '');
      router.replace(`/login?next=${encodeURIComponent(next)}`);
    }
  }, [status, error, pathname, search, router]);

  async function handleLogout() {
    if (leaving) return;
    setLeaving(true);
    await logout();
    router.replace('/login');
    setLeaving(false);
  }

  return (
    <div className="flex min-h-screen flex-col bg-background selection:bg-primary/10 selection:text-primary">
      {/* Teacher Workspace Header */}
      <header className="sticky top-0 z-40 w-full border-b border-border/60 bg-background/85 backdrop-blur-md transition-all">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <Brand />
            <span className="hidden rounded-full border border-amber-500/20 bg-amber-500/10 px-2.5 py-0.5 text-xs font-bold tracking-wider text-amber-600 sm:inline-block">
              GIÁO VIÊN
            </span>
          </div>
          {status === 'authenticated' && (
            <AppNavigation
              role={user.role}
              isAdmin={user.role === 'ADMIN'}
              name={user.displayName}
              busy={leaving}
              onLogout={() => void handleLogout()}
            />
          )}
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-6xl min-w-0 flex-1 px-5 py-8 sm:px-8 sm:py-10"
      >
        {status === 'loading' ? (
          <Loading>Đang xác minh quyền giáo viên…</Loading>
        ) : status === 'anonymous' ? (
          error ? (
            <div className="mx-auto max-w-lg space-y-4 py-8">
              <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
                Không thể xác minh phiên đăng nhập
              </h1>
              <ErrorNotice error={error} auth />
              <Link
                className={secondaryButton}
                href={`/login?next=${encodeURIComponent(pathname)}`}
              >
                Đăng nhập lại
              </Link>
            </div>
          ) : (
            <Loading>Đang chuyển hướng tới trang đăng nhập…</Loading>
          )
        ) : user.role !== 'TEACHER' ? (
          <Card asChild>
            <section className="mx-auto max-w-lg space-y-4 rounded-2xl border border-border/80 bg-surface p-8 text-center shadow-card">
              <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-destructive/10 text-destructive mb-2">
                <ShieldAlert aria-hidden className="size-7" />
              </span>
              <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
                403 — Không có quyền truy cập
              </h1>
              <p className="text-sm text-text-muted leading-relaxed">
                Khu vực Quản lý lớp học chỉ dành riêng cho tài khoản Giáo viên
                (TEACHER).
              </p>
              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href={user.role === 'ADMIN' ? '/admin/content' : '/dashboard'}
                  className={secondaryButton}
                >
                  Quay lại trang của bạn
                </Link>
              </div>
            </section>
          </Card>
        ) : (
          children
        )}
      </main>

      <footer className="border-t border-border/60 bg-surface/50 py-8 text-sm text-text-muted">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 text-center sm:flex-row sm:px-8 sm:text-left">
          <div className="flex items-center gap-2">
            <span className="font-bold text-foreground">VocaStep</span>
            <span>·</span>
            <span>Khu vực Giáo viên</span>
          </div>
          <p className="text-xs text-text-muted">
            Quản lý lớp học, học viên và mã tham gia an toàn.
          </p>
        </div>
      </footer>
    </div>
  );
}
