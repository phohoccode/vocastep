import Link from 'next/link';
import { BookOpen } from 'lucide-react';

export function Brand() {
  return (
    <Link
      href="/"
      className="group inline-flex min-h-11 shrink-0 items-center gap-3 text-xl font-bold tracking-tight transition-transform active:scale-[0.98]"
    >
      <span
        aria-hidden
        className="flex size-11 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-blue-700 text-primary-foreground shadow-md shadow-primary/20 ring-1 ring-white/20 transition-all group-hover:shadow-lg group-hover:shadow-primary/30"
      >
        <BookOpen className="transition-transform group-hover:scale-105" />
      </span>
      <span className="flex flex-col">
        <span className="font-extrabold tracking-tight text-foreground">
          Voca<span className="text-primary">Step</span>
        </span>
      </span>
    </Link>
  );
}
