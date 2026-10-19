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
import { Check, Target } from 'lucide-react';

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
    <>
      <PageHeading
        step="Bước 1 · Chọn mục tiêu"
        title="Bạn muốn học ở trình độ nào?"
      >
        <p>
          Đây là trình độ mục tiêu bạn muốn học, không phải kết quả đánh giá
          chính thức năng lực hiện tại.
        </p>
        <p className="mt-2 text-sm">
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
        >
          <fieldset>
            <legend className="sr-only">Trình độ CEFR mục tiêu</legend>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {levels.data.map((item) => (
                <Label
                  key={item.code}
                  className={`flex cursor-pointer items-start gap-4 rounded-panel border p-5 transition-colors ${item.code === selected?.code ? 'border-primary bg-primary-soft' : 'border-border bg-surface hover:border-primary'}`}
                >
                  <Input
                    className="mt-2 size-5 shrink-0 accent-primary"
                    type="radio"
                    name="level"
                    value={item.code}
                    checked={item.code === (selection ?? level)}
                    onChange={() => setSelection(item.code)}
                  />
                  <span className="space-y-2">
                    <span className="block text-xl font-bold">
                      <Target
                        aria-hidden
                        className="mr-1 inline text-primary"
                      />
                      {item.label}{' '}
                      {item.code === selected?.code && (
                        <span className="text-sm font-medium text-primary">
                          <>
                            <Check aria-hidden className="inline" /> Đã chọn
                          </>
                        </span>
                      )}
                    </span>
                    <span className="block text-sm text-text-muted">
                      {levelHelp[item.code]}
                    </span>
                  </span>
                </Label>
              ))}
            </div>
          </fieldset>
          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Button
              type="submit"
              disabled={!selected}
              className={primaryButton}
            >
              Khám phá chủ đề
            </Button>
            <p className="text-sm text-text-muted" aria-live="polite">
              {selected
                ? `Mục tiêu đã chọn: ${selected.label}`
                : 'Chọn một trình độ để tiếp tục.'}
            </p>
          </div>
        </form>
      )}
    </>
  );
}
