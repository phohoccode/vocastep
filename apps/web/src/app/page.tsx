import { Card } from '@/components/ui/card';
import Link from 'next/link';
import { primaryButton, secondaryButton } from '@/components/ui';
import {
  ArrowRight,
  BookOpenCheck,
  Sparkles,
  Headphones,
  Image as ImageIcon,
  Keyboard,
  PencilLine,
  Volume2,
} from 'lucide-react';
import { Brand } from '@/components/brand';

export default function Home() {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-5 sm:px-8">
      <header className="flex items-center gap-3 border-b border-border py-6">
        <Brand />
      </header>
      <main
        id="main-content"
        className="grid flex-1 items-center gap-8 py-12 sm:py-16 lg:grid-cols-[1.2fr_1fr]"
      >
        <Card asChild>
          <section
            aria-labelledby="welcome-title"
            className="w-full space-y-6 border-0 bg-transparent p-0 shadow-none sm:pr-6"
          >
            <p className="text-sm font-semibold text-primary">
              <Sparkles aria-hidden className="mr-1 inline" /> A Vocabulary
              Learning Platform
            </p>
            <h1
              id="welcome-title"
              className="text-3xl font-bold leading-tight sm:text-4xl"
            >
              Thêm từ mới. Thêm một bước tiến.
            </h1>
            <p className="max-w-xl leading-relaxed text-text-muted">
              Chọn mục tiêu CEFR, khám phá chủ đề và làm quen với từ vựng tiếng
              Anh qua những nghĩa cụ thể.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/login" className={primaryButton}>
                <ArrowRight aria-hidden /> Đăng nhập để khám phá
              </Link>
              <Link href="/register" className={secondaryButton}>
                Tạo tài khoản
              </Link>
            </div>
            <p className="flex items-center gap-2 text-sm text-text-muted">
              <BookOpenCheck aria-hidden className="text-primary" />
              Học theo mục tiêu của bạn, từng bước một.
            </p>
          </section>
        </Card>
        <Card className="space-y-5 border-primary/20 bg-primary-soft p-6 sm:p-8">
          <div className="flex items-center gap-3">
            <span className="rounded-control bg-accent p-3 text-accent-foreground">
              <BookOpenCheck aria-hidden />
            </span>
            <div>
              <h2 className="text-xl font-bold">Năm bước, một hành trình</h2>
              <p className="text-sm text-text-muted">Nghe · nhìn · ghi nhớ</p>
            </div>
          </div>
          <ol className="space-y-3">
            {[
              { label: 'Nghe và chọn từ', icon: Headphones },
              { label: 'Đọc từ và chọn hình', icon: ImageIcon },
              { label: 'Nghe và chọn hình', icon: Volume2 },
              { label: 'Hoàn thành từ', icon: PencilLine },
              { label: 'Nghe và viết lại', icon: Keyboard },
            ].map(({ label, icon: Icon }, index) => (
              <li
                key={label}
                className="flex items-center gap-3 rounded-control border bg-surface p-3"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-bold text-primary">
                  {index + 1}
                </span>
                <Icon aria-hidden className="text-primary" />
                <span className="font-medium">{label}</span>
              </li>
            ))}
          </ol>
          <p className="text-sm text-text-muted">
            Bắt đầu với mục tiêu từ Pre-A1 đến C2.
          </p>
        </Card>
      </main>
      <footer className="border-t border-border py-6 text-sm text-text-muted">
        VocaStep · One step at a time.
      </footer>
    </div>
  );
}
