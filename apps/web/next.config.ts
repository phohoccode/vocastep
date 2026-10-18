import type { NextConfig } from 'next';

const apiBaseUrl = new URL(
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3001/api/v1',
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

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
