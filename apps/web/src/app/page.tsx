import Link from 'next/link';
import { primaryButton, secondaryButton } from '@/components/ui';

export default function Home() {
  return (
    <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col px-6 sm:px-10">
      <header className="flex items-center gap-3 border-b border-border py-6">
        <span
          aria-hidden="true"
          className="flex size-10 items-center justify-center rounded-control bg-primary font-bold text-white"
        >
          V
        </span>
        <span className="text-xl font-semibold">VocaStep</span>
      </header>
      <main
        id="main-content"
        className="flex flex-1 items-center py-12 sm:py-16"
      >
        <section
          aria-labelledby="welcome-title"
          className="w-full max-w-2xl space-y-6 rounded-panel border border-border bg-surface p-6 shadow-sm sm:p-10"
        >
          <p className="text-sm font-semibold text-primary">
            A Vocabulary Learning Platform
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
              Đăng nhập để khám phá →
            </Link>
            <Link href="/register" className={secondaryButton}>
              Tạo tài khoản
            </Link>
          </div>
          <p className="text-sm text-text-muted">
            Các hoạt động luyện tập và báo cáo tiến độ sẽ được bổ sung sau.
          </p>
        </section>
      </main>
      <footer className="border-t border-border py-6 text-sm text-text-muted">
        VocaStep · One step at a time.
      </footer>
    </div>
  );
}
