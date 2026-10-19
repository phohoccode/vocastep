/** Private storage endpoints and external editorial URLs remain HTTPS-only.
 * HTTP is reserved for an explicitly configured loopback API gateway in dev. */
export function mediaGatewayBase(
  value: string | undefined,
  mode = 'production',
): string | null {
  if (!value || /[\s\\?#]/.test(value)) return null;
  try {
    const url = new URL(value);
    const rawPath = value.match(/^[a-z]+:\/\/[^/?#]+(\/[^?#]*)?/i)?.[1] ?? '/';
    if (
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      rawPath !== url.pathname ||
      !/^\/(?:[A-Za-z0-9_-]+\/)*api\/v1\/media-assets\/?$/.test(rawPath)
    )
      return null;
    const localHttp =
      mode === 'development' &&
      url.protocol === 'http:' &&
      /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?\//i.test(value);
    if (url.protocol !== 'https:' && !localHttp) return null;
    return url.href.replace(/\/$/, '');
  } catch {
    return null;
  }
}

export function mediaGatewayUrl(
  base: string | undefined,
  assetId: string,
  mode = 'production',
): string | null {
  const normalized = mediaGatewayBase(base, mode);
  return normalized && /^[a-f0-9]{30}$/.test(assetId)
    ? `${normalized}/${assetId}`
    : null;
}

export function browserMediaUrl(
  value: string | null | undefined,
  mode = 'production',
  gatewayBase?: string,
): boolean {
  if (!value || /[\s\\?#]/.test(value)) return false;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.search || url.hash) return false;
    if (url.protocol === 'https:') return true;
    const id = url.pathname.split('/').at(-1) ?? '';
    return (
      mode === 'development' && value === mediaGatewayUrl(gatewayBase, id, mode)
    );
  } catch {
    return false;
  }
}
