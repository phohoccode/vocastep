import { api, ApiClientError } from './api-client';
import type { AccessSession, Identity } from './types';

export type AuthSnapshot =
  | { status: 'loading'; user: null; error: null }
  | { status: 'anonymous'; user: null; error: ApiClientError | null }
  | { status: 'authenticated'; user: Identity; error: null };

/** Serializes rotation across tabs where Web Locks is available. No credential is shared. */
async function withCookieLock<T>(operation: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks)
    return navigator.locks.request('vocastep-auth-cookie', operation);
  return operation();
}

const initial: AuthSnapshot = { status: 'loading', user: null, error: null };

/** The only access-token owner. Never writes credentials to browser storage. */
export class AuthSession {
  private token: string | null = null;
  private snapshot: AuthSnapshot = initial;
  private listeners = new Set<() => void>();
  private bootstrapPromise: Promise<void> | null = null;
  private refreshPromise: Promise<void> | null = null;
  private revision = 0;
  private cookieQueue: Promise<unknown> = Promise.resolve();

  constructor(private readonly transport = api) {}

  getSnapshot = (): AuthSnapshot => this.snapshot;
  getServerSnapshot = (): AuthSnapshot => initial;
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private publish(snapshot: AuthSnapshot) {
    this.snapshot = snapshot;
    this.listeners.forEach((listener) => listener());
  }

  private accept(session: AccessSession, user = session.user) {
    this.token = session.accessToken;
    this.publish({ status: 'authenticated', user, error: null });
  }

  private clear(error: ApiClientError | null = null) {
    this.token = null;
    this.publish({ status: 'anonymous', user: null, error });
  }

  private cookieOperation<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.cookieQueue.then(() => withCookieLock(operation));
    this.cookieQueue = next.catch(() => undefined);
    return next;
  }

  bootstrap(): Promise<void> {
    this.bootstrapPromise ??= this.refresh().catch(() => undefined);
    return this.bootstrapPromise;
  }

  /** Every concurrent caller joins this refresh; /me never recursively refreshes. */
  refresh(): Promise<void> {
    if (this.refreshPromise) return this.refreshPromise;
    const revision = this.revision;
    this.refreshPromise = this.cookieOperation(async () => {
      try {
        const { data } = await this.transport.refresh();
        const { data: user } = await this.transport.me(data.accessToken);
        if (revision === this.revision) this.accept(data, user);
      } catch (error) {
        const normalized =
          error instanceof ApiClientError
            ? error
            : new ApiClientError(
                0,
                'NETWORK_ERROR',
                'Không thể xác nhận phiên đăng nhập.',
              );
        if (revision === this.revision)
          this.clear(normalized.status === 401 ? null : normalized);
        throw normalized;
      }
    }).finally(() => {
      this.refreshPromise = null;
    });
    return this.refreshPromise;
  }

  async login(input: { email: string; password: string }): Promise<void> {
    await this.bootstrap();
    const revision = ++this.revision;
    await this.refreshPromise?.catch(() => undefined);
    try {
      const { data } = await this.cookieOperation(() =>
        this.transport.login(input),
      );
      if (revision === this.revision) this.accept(data);
    } catch (error) {
      if (revision === this.revision) this.clear();
      throw error;
    }
  }

  async authenticated<T>(operation: (token: string) => Promise<T>): Promise<T> {
    const token = this.token;
    if (!token)
      throw new ApiClientError(401, 'UNAUTHORIZED', 'Bạn cần đăng nhập.');
    const revision = this.revision;
    try {
      return await operation(token);
    } catch (error) {
      if (!(error instanceof ApiClientError) || error.status !== 401)
        throw error;
      if (revision !== this.revision) throw error;
      // A concurrent request may already have rotated this token.
      if (this.token === token) await this.refresh();
      if (!this.token || revision !== this.revision) throw error;
      try {
        return await operation(this.token);
      } catch (retryError) {
        if (retryError instanceof ApiClientError && retryError.status === 401)
          this.clear();
        throw retryError;
      }
    }
  }

  async logout(): Promise<{ revoked: boolean }> {
    ++this.revision;
    this.clear();
    // Finish any rotation first so logout revokes the current cookie family.
    await this.refreshPromise?.catch(() => undefined);
    try {
      await this.cookieOperation(() => this.transport.logout());
      return { revoked: true };
    } catch {
      return { revoked: false };
    }
  }
}
