/** HTTPS media can be hosted independently of the web/API. Only development
 * permits HTTP media, at the exact configured loopback API gateway. */
export function browserMediaUrl(
  value: string | null | undefined,
  mode = process.env.NODE_ENV,
  apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ??
    'http://localhost:3001/api/v1',
): string | null {
  if (!value || /[\s\\?#]/.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.search || url.hash) return null;
    if (url.protocol === 'https:') return url.href;
    if (mode !== 'development' || url.protocol !== 'http:') return null;
    const api = new URL(apiBase);
    if (
      !/^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?\//i.test(
        apiBase,
      ) ||
      /[\s\\?#]/.test(apiBase) ||
      api.username ||
      api.password ||
      api.search ||
      api.hash ||
      url.origin !== api.origin
    )
      return null;
    const basePath = api.pathname.replace(/\/$/, '');
    if (!/^\/(?:[A-Za-z0-9_-]+\/)*api\/v1$/.test(basePath)) return null;
    const id = url.pathname.split('/').at(-1) ?? '';
    return /^[a-f0-9]{30}$/.test(id) &&
      value === `${api.origin}${basePath}/media-assets/${id}`
      ? url.href
      : null;
  } catch {
    return null;
  }
}
