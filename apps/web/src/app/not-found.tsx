import Link from 'next/link';
import { Compass, House } from 'lucide-react';
import { Brand } from '@/components/brand';
import { Card } from '@/components/ui/card';
import { buttonVariants } from '@/components/ui/button';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-5xl px-5 py-6">
      <Brand />
      <main id="main-content" className="py-16">
        <Card className="mx-auto max-w-lg space-y-5 text-center">
          <Compass aria-hidden className="mx-auto text-primary" />
          <p className="font-semibold text-primary">404</p>
          <h1 className="text-2xl font-bold">Không tìm thấy trang</h1>
          <p className="text-text-muted">
            Trang này không còn ở đây. Hãy trở về để tiếp tục hành trình.
          </p>
          <Link href="/" className={buttonVariants()}>
            <House aria-hidden />
            Về trang chủ
          </Link>
        </Card>
      </main>
    </div>
  );
}
