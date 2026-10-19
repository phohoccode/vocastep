import Link from 'next/link';
import { BookOpen } from 'lucide-react';

export function Brand() {
  return (
    <Link
      href="/"
      className="inline-flex min-h-11 shrink-0 items-center gap-3 text-xl font-bold tracking-tight"
    >
      <span
        aria-hidden
        className="flex size-11 items-center justify-center rounded-panel bg-primary text-primary-foreground shadow-sm"
      >
        <BookOpen />
      </span>
      VocaStep
    </Link>
  );
}
