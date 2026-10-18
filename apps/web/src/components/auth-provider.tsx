'use client';

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react';
import { AuthSession } from '@/lib/auth-session';
import {
  readLevelPreference,
  writeLevelPreference,
} from '@/lib/level-preference';
import type { CefrCode } from '@/lib/types';

interface ContextValue {
  session: AuthSession;
  level: CefrCode | null;
  preferenceReady: boolean;
  selectLevel: (code: CefrCode) => void;
  logoutNotice: string | null;
  logout: () => Promise<void>;
}

const AuthContext = createContext<ContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session] = useState(() => new AuthSession());
  const [level, setLevel] = useState<CefrCode | null>(null);
  const [preferenceReady, setPreferenceReady] = useState(false);
  const [logoutNotice, setLogoutNotice] = useState<string | null>(null);

  useEffect(() => {
    void session.bootstrap();
    // This reads a browser-only preference after hydration; it intentionally runs once.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLevel(readLevelPreference());
    setPreferenceReady(true);
  }, [session]);

  function selectLevel(code: CefrCode) {
    setLevel(code);
    writeLevelPreference(code);
  }

  async function logout() {
    const result = await session.logout();
    setLogoutNotice(
      result.revoked
        ? 'Đã đăng xuất.'
        : 'Đã xóa phiên trên giao diện. Chưa xác nhận thu hồi phiên tại máy chủ. Hãy kết nối lại và chọn “Thử đăng xuất lại” trước khi dùng thiết bị chung.',
    );
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        level,
        preferenceReady,
        selectLevel,
        logoutNotice,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('AuthProvider is required');
  const snapshot = useSyncExternalStore(
    context.session.subscribe,
    context.session.getSnapshot,
    context.session.getServerSnapshot,
  );
  return { ...context, ...snapshot };
}
