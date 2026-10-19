import { Brand } from '@/components/brand';
import { Card } from '@/components/ui/card';
import { GraduationCap } from 'lucide-react';
import { Suspense } from 'react';
import { Loading } from '@/components/ui';

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto min-h-screen max-w-6xl px-5 sm:px-8">
      <header className="border-b border-border py-5">
        <Brand />
      </header>
      <main id="main-content" className="py-10 sm:py-16">
        <Suspense fallback={<Loading />}>
          <div className="grid items-center gap-10 lg:grid-cols-2">
            <aside className="hidden space-y-5 lg:block">
              <GraduationCap aria-hidden className="text-primary" />
              <p className="text-sm font-semibold text-primary">
                A Vocabulary Learning Platform
              </p>
              <h2 className="text-4xl font-bold leading-tight">
                Mỗi từ mới mở thêm một cánh cửa.
              </h2>
              <p className="max-w-md text-text-muted">
                Chọn mục tiêu của bạn. Khám phá từ vựng theo chủ đề và luyện tập
                từng bước với VocaStep.
              </p>
            </aside>
            <Card className="mx-auto w-full max-w-xl gap-0 p-6 sm:p-10">
              {children}
            </Card>
          </div>
        </Suspense>
      </main>
    </div>
  );
}
