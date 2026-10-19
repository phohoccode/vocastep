'use client';

import { Button } from '@/components/ui/button';
import { useRef, useState } from 'react';
import { secondaryButton } from '@/components/ui';
import { safeLearningMedia } from '@/lib/learning';
import type { LearningPromptImage } from '@/lib/types';
import { Volume2, LoaderCircle } from 'lucide-react';

export function ActivityImage({ image }: { image: LearningPromptImage }) {
  const url = safeLearningMedia(image.url);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  return (
    <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-2xl border border-border/60 bg-muted/40 p-3 shadow-2xs">
      {url && !failed ? (
        // Dynamic approved API assets require a native error fallback, not an unrestricted Next image allowlist.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={image.altText}
          className={`max-h-44 max-w-full object-contain transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      ) : (
        <p role="status" className="text-center text-sm text-text-muted">
          Không thể tải hình. Tải lại bài để thử lại.
        </p>
      )}
      {url && !failed && !loaded && (
        <p
          role="status"
          className="absolute flex items-center gap-2 text-xs text-text-muted"
        >
          <LoaderCircle
            aria-hidden
            className="size-4 text-primary motion-safe:animate-spin"
          />
          <span>Đang tải hình…</span>
        </p>
      )}
    </div>
  );
}

export function ActivityAudio({
  url,
  ordinal,
}: {
  url: string;
  ordinal: number;
}) {
  const safeUrl = safeLearningMedia(url);
  const player = useRef<HTMLAudioElement>(null);
  const [failed, setFailed] = useState(false);
  const [plays, setPlays] = useState(0);
  const [loading, setLoading] = useState(false);
  const pending = useRef(false);

  async function play() {
    const element = player.current;
    if (!element || !safeUrl || pending.current) return;
    pending.current = true;
    setLoading(true);
    setFailed(false);
    try {
      // Clear a previous native media error before retrying a transient failure.
      if (element.error) element.load();
      element.currentTime = 0;
      await element.play();
      setPlays((n) => n + 1);
    } catch {
      setFailed(true);
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      {safeUrl && (
        <audio
          ref={player}
          src={safeUrl}
          preload="none"
          aria-label={`Âm thanh câu ${ordinal}`}
          onError={() => setFailed(true)}
        />
      )}
      <Button
        type="button"
        disabled={!safeUrl || loading}
        onClick={() => void play()}
        className={`${secondaryButton} gap-2 rounded-xl border-primary/20 bg-primary-soft/60 font-semibold text-primary shadow-xs hover:bg-primary-soft hover:border-primary/40`}
        aria-busy={loading}
        aria-label={`${plays ? 'Nghe lại' : 'Nghe'} câu ${ordinal}`}
      >
        {loading ? (
          'Đang tải âm thanh…'
        ) : (
          <>
            <Volume2 aria-hidden className="size-4 text-primary" />{' '}
            {plays ? 'Nghe lại' : 'Nghe âm thanh'}
          </>
        )}
      </Button>
      {loading && (
        <p role="status" className="text-xs text-text-muted">
          Đang tải âm thanh…
        </p>
      )}
      {(failed || !safeUrl) && (
        <p role="status" className="text-xs font-medium text-error">
          Không thể phát âm thanh. Thử nghe lại hoặc tải lại trạng thái bài học.
        </p>
      )}
    </div>
  );
}
