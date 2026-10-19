'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import {
  ErrorNotice,
  Loading,
  PageHeading,
  primaryButton,
} from '@/components/ui';
import { levelHelp, loadLevels } from '@/lib/catalogue';
import { safeNextPath } from '@/lib/safe-next';
import type { CefrCode } from '@/lib/types';
import { useResource } from '@/lib/use-resource';
import { Check, Target, Compass, ArrowRight } from 'lucide-react';

const LEVEL_COLORS: Record<string, string> = {
  PRE_A1: 'bg-sky-500/10 text-sky-600 border-sky-200/60',
  A1: 'bg-emerald-500/10 text-emerald-600 border-emerald-200/60',
  A2: 'bg-teal-500/10 text-teal-600 border-teal-200/60',
  B1: 'bg-blue-500/10 text-blue-600 border-blue-200/60',
  B2: 'bg-indigo-500/10 text-indigo-600 border-indigo-200/60',
  C1: 'bg-purple-500/10 text-purple-600 border-purple-200/60',
  C2: 'bg-rose-500/10 text-rose-600 border-rose-200/60',
};

export function LevelsPage() {
  const { level, selectLevel } = useAuth();
  const [selection, setSelection] = useState<CefrCode | null>(level);
  const levels = useResource(loadLevels, 'levels');
  const router = useRouter();
  const search = useSearchParams();
  const selected = levels.data?.find(
    (item) => item.code === (selection ?? level),
  );

  return (
    <div className="space-y-8">
      <PageHeading
        step="Bước 1 · Chọn mục tiêu"
        title="Bạn muốn học ở trình độ nào?"
      >
        <p>
          Đây là trình độ mục tiêu bạn muốn học, không phải kết quả đánh giá
          chính thức năng lực hiện tại.
        </p>
        <p className="mt-1 text-sm text-text-muted">
          Lựa chọn được lưu riêng trên thiết bị này. Bạn có thể đổi bất cứ lúc
          nào.
        </p>
      </PageHeading>

      {levels.loading && <Loading>Đang tải danh mục trình độ…</Loading>}
      {levels.error && (
        <ErrorNotice error={levels.error} onRetry={levels.retry} />
      )}

      {levels.data && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!selected) return;
            selectLevel(selected.code);
            const next = safeNextPath(search.get('next'));
            router.push(next?.startsWith('/topics') ? next : '/topics');
          }}
          className="space-y-8"
        >
          <fieldset>
            <legend className="sr-only">Trình độ CEFR mục tiêu</legend>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {levels.data.map((item) => {
                const isSelected = item.code === selected?.code;
                const colorClass =
                  LEVEL_COLORS[item.code] ??
                  'bg-primary/10 text-primary border-primary/20';

                return (
                  <Label
                    key={item.code}
                    className={`group relative flex cursor-pointer flex-col justify-between rounded-2xl border p-5 transition-all duration-200 ${
                      isSelected
                        ? 'border-primary ring-2 ring-primary/20 bg-primary-soft/60 shadow-sm'
                        : 'border-border/80 bg-surface hover:border-primary/40 hover:shadow-xs'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-3 mb-3">
                        <span
                          className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs font-bold ${colorClass}`}
                        >
                          {item.label}
                        </span>
                        <Input
                          className="size-5 shrink-0 accent-primary cursor-pointer transition-transform group-hover:scale-110"
                          type="radio"
                          name="level"
                          value={item.code}
                          checked={item.code === (selection ?? level)}
                          onChange={() => setSelection(item.code)}
                        />
                      </div>

                      <div className="space-y-2">
                        <span className="flex items-center justify-between text-lg font-bold text-foreground">
                          <span className="flex items-center gap-1.5">
                            <Target
                              aria-hidden
                              className="size-4 text-primary"
                            />
                            {item.label}
                          </span>
                          {isSelected && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-0.5 text-xs font-bold text-white shadow-2xs">
                              <Check aria-hidden className="size-3" /> Đã chọn
                            </span>
                          )}
                        </span>
                        <span className="block text-sm text-text-muted leading-relaxed">
                          {levelHelp[item.code]}
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 border-t border-border/40 pt-3 flex items-center justify-between text-xs text-text-muted">
                      <span>Bậc {item.sortOrder + 1}/7</span>
                      <span className="font-medium group-hover:text-primary transition-colors">
                        {isSelected ? 'Đang chọn' : 'Nhấp để chọn →'}
                      </span>
                    </div>
                  </Label>
                );
              })}
            </div>
          </fieldset>

          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border/70 bg-surface/80 p-5 shadow-xs backdrop-blur-xs">
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Compass aria-hidden className="size-5" />
              </span>
              <div>
                <p
                  className="text-sm font-semibold text-foreground"
                  aria-live="polite"
                >
                  {selected
                    ? `Mục tiêu đã chọn: ${selected.label}`
                    : 'Chọn một trình độ để tiếp tục.'}
                </p>
                <p className="text-xs text-text-muted">
                  Bạn có thể đổi trình độ mục tiêu bất cứ lúc nào trong quá
                  trình học.
                </p>
              </div>
            </div>

            <Button
              type="submit"
              disabled={!selected}
              className={`${primaryButton} text-base px-6 shadow-xs hover:shadow-sm`}
            >
              <span>Khám phá chủ đề</span>
              <ArrowRight aria-hidden className="size-4 ml-1" />
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
