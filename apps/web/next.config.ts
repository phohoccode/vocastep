import type { NextConfig } from 'next';

const rawApiBaseUrl =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3001/api/v1';
const apiBaseUrl = new URL(
  rawApiBaseUrl.startsWith('/')
    ? `http://localhost:3001${rawApiBaseUrl}`
    : rawApiBaseUrl,
);
if (
  !['http:', 'https:'].includes(apiBaseUrl.protocol) ||
  apiBaseUrl.username ||
  apiBaseUrl.password
) {
  throw new Error(
    'NEXT_PUBLIC_API_BASE_URL must be an HTTP(S) URL without credentials',
  );
}

const backendOrigin = apiBaseUrl.origin;
const backendBasePath = apiBaseUrl.pathname.replace(/\/$/, '');

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  async rewrites() {
    return [
      {
        source: '/api/v1/:path*',
        destination: `${backendOrigin}${backendBasePath}/:path*`,
      },
    ];
  },
};

export default nextConfig;
