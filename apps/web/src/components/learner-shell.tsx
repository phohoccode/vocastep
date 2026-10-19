'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from './auth-provider';
import { Loading } from './ui';
import { Brand } from './brand';
import { AppNavigation } from './app-navigation';
import { Sparkles } from 'lucide-react';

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
    <div className="flex min-h-screen flex-col bg-background selection:bg-primary/10 selection:text-primary">
      <header className="sticky top-0 z-40 w-full border-b border-border/60 bg-background/85 backdrop-blur-md transition-all">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Brand />
          {status === 'authenticated' && (
            <AppNavigation
              role={user.role}
              isAdmin={user.role === 'ADMIN'}
              name={user.displayName}
              busy={signingOut}
              onLogout={() => void signOut()}
            />
          )}
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-6xl min-w-0 flex-1 px-5 py-8 sm:px-8 sm:py-10"
      >
        {status === 'authenticated' ? (
          <>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-border/40 pb-4">
              <p className="flex items-center gap-2 text-sm font-medium text-text-muted">
                <Sparkles aria-hidden className="size-4 text-accent" />
                <span>
                  Xin chào,{' '}
                  <strong className="font-semibold text-foreground">
                    {user.displayName}
                  </strong>
                </span>
              </p>
            </div>
            {children}
          </>
        ) : (
          <Loading>Đang kiểm tra phiên đăng nhập…</Loading>
        )}
      </main>

      <footer className="border-t border-border/60 bg-surface/50 py-8 text-sm text-text-muted">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-5 text-center sm:flex-row sm:px-8 sm:text-left">
          <div className="flex items-center gap-2">
            <span className="font-bold text-foreground">VocaStep</span>
            <span>·</span>
            <span>A Vocabulary Learning Platform</span>
          </div>
          <p className="text-xs text-text-muted">
            Học từ vựng tiếng Anh theo mục tiêu CEFR chuẩn quốc tế.
          </p>
        </div>
      </footer>
    </div>
  );
}
