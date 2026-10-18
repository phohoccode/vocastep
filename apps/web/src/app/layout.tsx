import type { Metadata } from 'next';
import { Geist } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/components/auth-provider';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin', 'vietnamese'],
});

export const metadata: Metadata = {
  title: 'VocaStep — A Vocabulary Learning Platform',
  description:
    'A friendly place to build your English vocabulary, step by step.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="vi" className={`${geistSans.variable} h-full antialiased`}>
      <body className="min-h-full">
        <a
          href="#main-content"
          className="sr-only rounded-control bg-surface p-3 text-primary focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-10"
        >
          Đến nội dung chính
        </a>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
