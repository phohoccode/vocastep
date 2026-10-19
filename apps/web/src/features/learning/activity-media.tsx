'use client';

import { Button } from '@/components/ui/button';

import { useRef, useState } from 'react';
import { secondaryButton } from '@/components/ui';
import { safeLearningMedia } from '@/lib/learning';
import type { LearningPromptImage } from '@/lib/types';
import { Volume2 } from 'lucide-react';

export function ActivityImage({ image }: { image: LearningPromptImage }) {
  const url = safeLearningMedia(image.url);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  return (
    <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-control bg-primary-soft p-3">
      {url && !failed ? (
        // Dynamic approved API assets require a native error fallback, not an unrestricted Next image allowlist.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={image.altText}
          className={`max-h-44 max-w-full object-contain ${loaded ? '' : 'opacity-0'}`}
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
        <p role="status" className="absolute text-sm text-text-muted">
          Đang tải hình…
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
        className={secondaryButton}
        aria-busy={loading}
        aria-label={`${plays ? 'Nghe lại' : 'Nghe'} câu ${ordinal}`}
      >
        {loading ? (
          'Đang tải âm thanh…'
        ) : (
          <>
            <Volume2 aria-hidden /> {plays ? 'Nghe lại' : 'Nghe âm thanh'}
          </>
        )}
      </Button>
      {loading && <p role="status">Đang tải âm thanh…</p>}
      {(failed || !safeUrl) && (
        <p role="status" className="text-sm text-error">
          Không thể phát âm thanh. Thử nghe lại hoặc tải lại trạng thái bài học.
        </p>
      )}
    </div>
  );
}
