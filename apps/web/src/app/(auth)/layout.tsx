import { Brand } from '@/components/brand';
import { Card } from '@/components/ui/card';
import { GraduationCap, CheckCircle2, Sparkles } from 'lucide-react';
import { Suspense } from 'react';
import { Loading } from '@/components/ui';

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-background selection:bg-primary/10 selection:text-primary">
      <header className="w-full border-b border-border/60 bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-8">
          <Brand />
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto flex w-full max-w-6xl flex-1 items-center px-5 py-10 sm:px-8 sm:py-16"
      >
        <Suspense fallback={<Loading />}>
          <div className="grid w-full items-center gap-12 lg:grid-cols-2">
            <aside className="hidden space-y-6 lg:block pr-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary-soft px-3.5 py-1 text-xs font-semibold text-primary">
                <GraduationCap aria-hidden className="size-4 text-primary" />
                <span>A Vocabulary Learning Platform</span>
              </div>
              <h2 className="text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl leading-tight">
                Mỗi từ mới mở thêm một{' '}
                <span className="bg-gradient-to-r from-primary to-blue-600 bg-clip-text text-transparent">
                  cánh cửa.
                </span>
              </h2>
              <p className="max-w-md text-base text-text-muted leading-relaxed">
                Chọn mục tiêu của bạn. Khám phá từ vựng theo chủ đề và luyện tập
                từng bước với VocaStep.
              </p>

              <div className="space-y-3 pt-2">
                {[
                  {
                    title: '7 Trình độ chuẩn CEFR',
                    desc: 'Từ Pre-A1 tới C2 phân cấp rõ ràng',
                  },
                  {
                    title: '5 Hoạt động tương tác',
                    desc: 'Nghe, nhìn, điền từ và chép chính tả',
                  },
                  {
                    title: 'Tiến độ lưu an toàn',
                    desc: 'Học mọi lúc, không sợ gián đoạn',
                  },
                ].map(({ title, desc }) => (
                  <div
                    key={title}
                    className="flex items-start gap-3 rounded-xl border border-border/60 bg-surface/60 p-3.5"
                  >
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <CheckCircle2 aria-hidden className="size-4" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-foreground">
                        {title}
                      </p>
                      <p className="text-xs text-text-muted">{desc}</p>
                    </div>
                  </div>
                ))}
              </div>

              <p className="flex items-center gap-2 text-xs font-medium text-text-muted pt-2">
                <Sparkles aria-hidden className="size-3.5 text-accent" />
                Học từ vựng tự nhiên, bền vững và hiệu quả.
              </p>
            </aside>

            <Card className="mx-auto w-full max-w-xl rounded-2xl border-border/80 bg-surface p-6 sm:p-10 shadow-card">
              {children}
            </Card>
          </div>
        </Suspense>
      </main>

      <footer className="border-t border-border/60 bg-surface/40 py-6 text-center text-xs text-text-muted">
        VocaStep · A Vocabulary Learning Platform
      </footer>
    </div>
  );
}
