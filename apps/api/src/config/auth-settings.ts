export interface AuthSettings {
  secret: string;
  issuer: string;
  audience: string;
  accessSeconds: number;
  refreshSeconds: number;
  rateLimit: number;
  rateWindowMs: number;
}

export function authSettings(
  input: Record<string, unknown>,
): AuthSettings | undefined {
  if (
    input.AUTH_ENABLED !== undefined &&
    input.AUTH_ENABLED !== 'true' &&
    input.AUTH_ENABLED !== 'false'
  ) {
    throw new Error('AUTH_ENABLED must be true or false');
  }
  if (input.AUTH_ENABLED !== 'true') return undefined;
  const secret = input.JWT_ACCESS_SECRET;
  if (
    typeof secret !== 'string' ||
    Buffer.byteLength(secret) < 32 ||
    /^\s*$/.test(secret) ||
    /replace|placeholder/i.test(secret)
  ) {
    throw new Error(
      'JWT_ACCESS_SECRET must contain at least 32 bytes of independently generated secret material',
    );
  }
  const bounded = (
    name: string,
    fallback: number,
    min: number,
    max: number,
  ): number => {
    const raw = input[name] ?? String(fallback);
    if (
      typeof raw !== 'string' ||
      !/^\d+$/.test(raw) ||
      Number(raw) < min ||
      Number(raw) > max
    ) {
      throw new Error(`${name} is outside its supported integer range`);
    }
    return Number(raw);
  };
  const label = (name: string, fallback: string): string => {
    const value = input[name] ?? fallback;
    if (typeof value !== 'string' || !/^[A-Za-z0-9:/.\-_]{1,128}$/.test(value))
      throw new Error(`${name} must be a bounded identifier`);
    return value;
  };
  return {
    secret,
    issuer: label('JWT_ACCESS_ISSUER', 'vocastep-api'),
    audience: label('JWT_ACCESS_AUDIENCE', 'vocastep-web'),
    accessSeconds: bounded('JWT_ACCESS_TTL_SECONDS', 900, 60, 900),
    refreshSeconds: bounded('REFRESH_TOKEN_TTL_SECONDS', 604800, 300, 2592000),
    rateLimit: bounded('AUTH_RATE_LIMIT', 10, 1, 1000),
    rateWindowMs: bounded('AUTH_RATE_WINDOW_SECONDS', 60, 1, 3600) * 1000,
  };
}
