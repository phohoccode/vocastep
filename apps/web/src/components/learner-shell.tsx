'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from './auth-provider';
import { Loading } from './ui';
import { Brand } from './brand';
import { AppNavigation } from './app-navigation';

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
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-5 sm:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border py-5">
        <Brand />
        {status === 'authenticated' && (
          <AppNavigation
            isAdmin={user.role === 'ADMIN'}
            name={user.displayName}
            busy={signingOut}
            onLogout={() => void signOut()}
          />
        )}
      </header>
      <main id="main-content" className="min-w-0 flex-1 py-8 sm:py-12">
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
