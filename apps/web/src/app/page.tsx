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
  CheckCircle2,
  Layers,
  GraduationCap,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { Brand } from '@/components/brand';

const ACTIVITIES = [
  {
    step: 1,
    label: 'Nghe và chọn từ',
    code: 'AUDIO_TO_WORD',
    desc: 'Luyện phản xạ nghe và đối chiếu với từ viết chính xác.',
    icon: Headphones,
    color: 'from-blue-500/10 to-blue-600/5 text-blue-600 border-blue-200/60',
  },
  {
    step: 2,
    label: 'Đọc từ và chọn hình',
    code: 'WORD_TO_IMAGE',
    desc: 'Gắn kết từ vựng với hình ảnh minh họa trực quan sinh động.',
    icon: ImageIcon,
    color:
      'from-emerald-500/10 to-emerald-600/5 text-emerald-600 border-emerald-200/60',
  },
  {
    step: 3,
    label: 'Nghe và chọn hình',
    code: 'AUDIO_TO_IMAGE',
    desc: 'Nhận diện nghĩa trực tiếp qua âm thanh mà không phụ thuộc mặt chữ.',
    icon: Volume2,
    color:
      'from-purple-500/10 to-purple-600/5 text-purple-600 border-purple-200/60',
  },
  {
    step: 4,
    label: 'Hoàn thành từ',
    code: 'FILL_IN',
    desc: 'Điền từ còn thiếu dựa trên ngữ cảnh và hình ảnh gợi ý.',
    icon: PencilLine,
    color:
      'from-amber-500/10 to-amber-600/5 text-amber-600 border-amber-200/60',
  },
  {
    step: 5,
    label: 'Nghe và viết lại',
    code: 'DICTATION',
    desc: 'Đỉnh cao ghi nhớ: nghe phát âm chuẩn và tự gõ lại toàn bộ từ.',
    icon: Keyboard,
    color: 'from-rose-500/10 to-rose-600/5 text-rose-600 border-rose-200/60',
  },
];

const CEFR_LEVELS = [
  {
    code: 'Pre-A1',
    label: 'Khởi đầu',
    desc: 'Làm quen các từ cơ bản đầu tiên',
  },
  { code: 'A1', label: 'Cơ bản', desc: 'Từ vựng sinh hoạt hàng ngày' },
  { code: 'A2', label: 'Sơ cấp', desc: 'Giao tiếp tình huống quen thuộc' },
  { code: 'B1', label: 'Trung cấp', desc: 'Mở rộng chủ đề học tập, công việc' },
  { code: 'B2', label: 'Trung cấp trên', desc: 'Diễn đạt ý kiến và lập luận' },
  { code: 'C1', label: 'Cao cấp', desc: 'Từ vựng học thuật chuyên sâu' },
  { code: 'C2', label: 'Thành thạo', desc: 'Tự nhiên như người bản xứ' },
];

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-background selection:bg-primary/10 selection:text-primary">
      {/* Top Header */}
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:gap-4 sm:px-8 sm:py-4">
          <Brand />
          <nav
            aria-label="Điều hướng công khai"
            className="flex items-center gap-2 sm:gap-3"
          >
            <Link
              href="/login"
              className={`${secondaryButton} px-3 py-1.5 text-xs sm:px-4 sm:py-2 sm:text-sm`}
            >
              Đăng nhập
            </Link>
            <Link
              href="/register"
              className={`${primaryButton} px-3 py-1.5 text-xs sm:px-4 sm:py-2 sm:text-sm`}
            >
              Tạo tài khoản
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content" className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-border/40 py-16 sm:py-24 lg:py-28">
          <div className="mx-auto max-w-6xl px-4 sm:px-8">
            <div className="grid items-center gap-12 lg:grid-cols-[1.15fr_0.85fr]">
              <div className="space-y-6 text-left">
                <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary-soft/80 px-3.5 py-1.5 text-xs font-semibold text-primary shadow-2xs">
                  <Sparkles aria-hidden className="size-3.5 text-primary" />
                  <span>A Vocabulary Learning Platform</span>
                </div>

                <h1
                  id="welcome-title"
                  className="text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl lg:text-6xl"
                >
                  Thêm từ mới. <br className="hidden sm:inline" />
                  <span className="bg-gradient-to-r from-primary to-blue-600 bg-clip-text text-transparent">
                    Thêm một bước tiến.
                  </span>
                </h1>

                <p className="max-w-xl text-base leading-relaxed text-text-muted sm:text-lg">
                  Chọn mục tiêu CEFR, khám phá chủ đề và làm quen với từ vựng
                  tiếng Anh qua những nghĩa cụ thể cùng 5 hoạt động học tương
                  tác khoa học.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Link
                    href="/login"
                    className={`${primaryButton} gap-2 text-base shadow-sm hover:shadow-md`}
                  >
                    <ArrowRight aria-hidden /> Đăng nhập để khám phá
                  </Link>
                  <Link
                    href="/register"
                    className={`${secondaryButton} text-base`}
                  >
                    Tạo tài khoản
                  </Link>
                </div>

                <div className="flex flex-wrap items-center gap-4 sm:gap-6 pt-4 text-xs font-medium text-text-muted">
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 aria-hidden className="size-4 text-success" />
                    7 Cấp độ CEFR chuẩn
                  </span>
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 aria-hidden className="size-4 text-success" />
                    5 Bước học tuần tự
                  </span>
                  <span className="flex items-center gap-1.5">
                    <CheckCircle2 aria-hidden className="size-4 text-success" />
                    Âm thanh & hình ảnh trực quan
                  </span>
                </div>
              </div>

              {/* Hero Feature Card Showcase */}
              <div className="relative">
                <div className="pointer-events-none absolute inset-0 rounded-3xl bg-gradient-to-r from-primary/20 to-accent/20 opacity-70 blur-lg" />
                <Card className="relative space-y-6 rounded-2xl border-border/80 bg-surface/95 p-6 shadow-card backdrop-blur-xs sm:p-8">
                  <div className="flex items-center gap-3 border-b border-border/50 pb-5">
                    <span className="flex size-11 items-center justify-center rounded-xl bg-accent/20 text-accent-foreground font-bold shadow-2xs">
                      <BookOpenCheck
                        aria-hidden
                        className="size-5 text-amber-600"
                      />
                    </span>
                    <div>
                      <h2 className="text-xl font-bold text-foreground">
                        Năm bước, một hành trình
                      </h2>
                      <p className="text-xs text-text-muted">
                        Nghe · nhìn · ghi nhớ từ vựng sâu sắc
                      </p>
                    </div>
                  </div>

                  <ol className="space-y-2.5">
                    {ACTIVITIES.map(({ label, step, icon: Icon, desc }) => (
                      <li
                        key={label}
                        className="group flex items-start gap-3 rounded-xl border border-border/60 bg-muted/30 p-3 transition-colors hover:border-primary/40 hover:bg-primary-soft/30"
                      >
                        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
                          {step}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <Icon aria-hidden className="size-4 text-primary" />
                            <span className="text-sm font-semibold text-foreground">
                              {label}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-text-muted leading-tight">
                            {desc}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>

                  <div className="rounded-xl border border-primary/20 bg-primary-soft/50 p-3.5 text-center">
                    <p className="text-xs font-medium text-primary">
                      Bắt đầu với mục tiêu từ Pre-A1 đến C2. Học theo tốc độ của
                      bạn.
                    </p>
                  </div>
                </Card>
              </div>
            </div>
          </div>
        </section>

        {/* 5 Activities Detailed Grid */}
        <section className="py-16 sm:py-20 border-b border-border/40 bg-surface/40">
          <div className="mx-auto max-w-6xl px-4 sm:px-8">
            <div className="mx-auto max-w-2xl text-center space-y-3 mb-12">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-bold text-amber-800">
                <Zap aria-hidden className="size-3.5 text-amber-600" />
                Phương pháp học tuần tự
              </span>
              <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl text-foreground">
                Quy trình 5 hoạt động cố định
              </h2>
              <p className="text-text-muted text-base">
                Mỗi chủ đề được dẫn dắt qua 5 thử thách từ nhận diện đến viết
                chính tả, giúp từ vựng ghi sâu vào trí nhớ dài hạn.
              </p>
            </div>

            <div className="grid gap-4 sm:gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {ACTIVITIES.map(({ step, label, desc, icon: Icon, color }) => (
                <Card
                  key={step}
                  className="group relative flex flex-col justify-between rounded-2xl border-border/80 bg-surface p-6 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card hover:border-primary/40"
                >
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="flex size-10 items-center justify-center rounded-xl bg-primary-soft text-primary font-extrabold text-sm border border-primary/15">
                        0{step}
                      </span>
                      <span
                        className={`flex size-10 items-center justify-center rounded-xl border bg-gradient-to-br ${color}`}
                      >
                        <Icon aria-hidden className="size-5" />
                      </span>
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-foreground group-hover:text-primary transition-colors">
                        {label}
                      </h3>
                      <p className="mt-2 text-sm text-text-muted leading-relaxed">
                        {desc}
                      </p>
                    </div>
                  </div>
                  <div className="mt-5 border-t border-border/40 pt-3">
                    <span className="text-xs font-semibold text-primary inline-flex items-center gap-1">
                      Hoạt động {step}/5{' '}
                      <ArrowRight aria-hidden className="size-3" />
                    </span>
                  </div>
                </Card>
              ))}

              {/* 6th Card - Summary / Benefit */}
              <Card className="flex flex-col justify-between rounded-2xl border border-primary/30 bg-gradient-to-br from-primary-soft/60 to-blue-50/40 p-6 shadow-xs">
                <div className="space-y-4">
                  <div className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground font-bold shadow-xs">
                    <Layers aria-hidden className="size-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-foreground">
                      Lưu trữ tiến độ tức thì
                    </h3>
                    <p className="mt-2 text-sm text-text-muted leading-relaxed">
                      Tiến độ từng câu được xác thực và lưu an toàn trên máy
                      chủ. Bạn có thể tiếp tục bất cứ lúc nào mà không sợ mất
                      kết quả.
                    </p>
                  </div>
                </div>
                <div className="mt-5 border-t border-primary/10 pt-3">
                  <Link
                    href="/register"
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    Bắt đầu học ngay →
                  </Link>
                </div>
              </Card>
            </div>
          </div>
        </section>

        {/* CEFR Levels Showcase */}
        <section className="py-16 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-8">
            <div className="mx-auto max-w-2xl text-center space-y-3 mb-12">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 text-xs font-bold text-primary">
                <GraduationCap aria-hidden className="size-3.5 text-primary" />
                Khung tham chiếu Châu Âu
              </span>
              <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl text-foreground">
                Hệ thống 7 cấp độ CEFR
              </h2>
              <p className="text-text-muted text-base">
                Từ người mới bắt đầu đến người dùng thành thạo, VocaStep cung
                cấp từ vựng phân cấp rõ ràng theo mục tiêu học tập của bạn.
              </p>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
              {CEFR_LEVELS.map(({ code, label, desc }, idx) => (
                <div
                  key={code}
                  className="flex flex-col rounded-xl border border-border/70 bg-surface p-4 shadow-2xs transition-all hover:border-primary/40 hover:shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="rounded-lg bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">
                      {code}
                    </span>
                    <span className="text-xs text-text-muted font-medium">
                      Bậc {idx + 1}
                    </span>
                  </div>
                  <h3 className="font-bold text-foreground text-base">
                    {label}
                  </h3>
                  <p className="mt-1 text-xs text-text-muted leading-relaxed">
                    {desc}
                  </p>
                </div>
              ))}
              <div className="flex flex-col justify-center items-center rounded-xl border border-dashed border-border/80 bg-muted/20 p-4 text-center">
                <p className="text-xs font-medium text-text-muted">
                  Bạn có thể đổi trình độ mục tiêu bất cứ lúc nào trong trang
                  học tập.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Final CTA Banner */}
        <section className="border-t border-border/60 bg-gradient-to-b from-surface/50 to-primary-soft/30 py-16 text-center">
          <div className="mx-auto max-w-3xl px-4 space-y-6 sm:px-5">
            <h2 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
              Sẵn sàng xây dựng vốn từ vựng vững chắc?
            </h2>
            <p className="text-base text-text-muted leading-relaxed max-w-xl mx-auto">
              Không quảng cáo, không phân tâm. Học từng bước, cảm nhận sự tiến
              bộ rõ rệt qua từng chủ đề.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                href="/register"
                className={`${primaryButton} text-base px-8`}
              >
                Bắt đầu miễn phí
              </Link>
              <Link href="/login" className={`${secondaryButton} text-base`}>
                Đăng nhập tài khoản
              </Link>
            </div>
            <p className="flex items-center justify-center gap-2 text-xs text-text-muted">
              <ShieldCheck aria-hidden className="size-4 text-primary" />
              Học theo mục tiêu của bạn, từng bước một.
            </p>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/60 bg-surface py-8 text-sm text-text-muted">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-4 text-center sm:flex-row sm:px-8 sm:text-left">
          <Brand />
          <p className="text-xs text-text-muted">
            VocaStep · One step at a time. A Vocabulary Learning Platform.
          </p>
        </div>
      </footer>
    </div>
  );
}
