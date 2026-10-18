import type { CookieOptions, Request, Response } from 'express';
import type { Environment } from '../config/environment';

export const REFRESH_COOKIE = 'vocastep_refresh';
export function cookieOptions(production: boolean): CookieOptions {
  return {
    httpOnly: true,
    secure: production,
    sameSite: 'lax',
    path: '/api/v1/auth',
  };
}
export function setRefreshCookie(
  response: Response,
  raw: string,
  config: Environment,
): void {
  response.cookie(REFRESH_COOKIE, raw, {
    ...cookieOptions(config.NODE_ENV === 'production'),
    maxAge: (config.AUTH?.refreshSeconds ?? 0) * 1000,
  });
}
export function clearRefreshCookie(
  response: Response,
  config: Environment,
): void {
  response.clearCookie(
    REFRESH_COOKIE,
    cookieOptions(config.NODE_ENV === 'production'),
  );
}
export function readRefreshCookie(request: Request): string | undefined {
  const header = request.headers.cookie;
  if (!header || header.length > 8192) return undefined;
  const candidates = header
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part.startsWith(`${REFRESH_COOKIE}=`));
  return candidates.length === 1
    ? candidates[0].slice(REFRESH_COOKIE.length + 1)
    : undefined;
}
