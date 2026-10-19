import Link from 'next/link';
import { Compass, House } from 'lucide-react';
import { Brand } from '@/components/brand';
import { Card } from '@/components/ui/card';
import { buttonVariants } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-background selection:bg-primary/10 selection:text-primary">
      <header className="border-b border-border/60 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-5 py-4">
          <Brand />
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto flex w-full max-w-5xl flex-1 items-center justify-center px-5 py-16"
      >
        <Card className="mx-auto w-full max-w-lg space-y-5 rounded-2xl border-border/80 bg-surface/95 p-8 sm:p-10 text-center shadow-card backdrop-blur-xs">
          <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Compass aria-hidden className="size-7" />
          </span>
          <div className="space-y-1">
            <span className="rounded-full bg-accent-soft px-3 py-1 font-mono text-xs font-bold text-accent-foreground">
              404
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl pt-2">
              Không tìm thấy trang
            </h1>
          </div>
          <p className="text-sm text-text-muted leading-relaxed">
            Trang này không còn ở đây hoặc đường dẫn chưa chính xác. Hãy trở về
            để tiếp tục hành trình từ vựng của bạn.
          </p>
          <div className="pt-2">
            <Link
              href="/"
              className={`${buttonVariants()} gap-2 text-base px-6 shadow-xs`}
            >
              <House aria-hidden className="size-4" />
              <span>Về trang chủ</span>
            </Link>
          </div>
        </Card>
      </main>

      <footer className="border-t border-border/60 py-6 text-center text-xs text-text-muted">
        VocaStep · A Vocabulary Learning Platform
      </footer>
    </div>
  );
}
