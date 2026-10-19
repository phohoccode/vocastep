'use client';

import { useState } from 'react';
import type { PublicMedia } from '@/lib/types';
import { browserMediaUrl } from '@/lib/media-url';
import { Image as ImageIcon, VolumeX } from 'lucide-react';

export function approvedMediaUrl(
  media: PublicMedia | null,
  type: PublicMedia['type'],
): string | null {
  if (
    !media ||
    media.type !== type ||
    (type === 'IMAGE' && !media.altText?.trim())
  )
    return null;
  return browserMediaUrl(media.url);
}

export function MediaImage({
  media,
  compact = false,
}: {
  media: PublicMedia | null;
  compact?: boolean;
}) {
  const url = approvedMediaUrl(media, 'IMAGE');
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return (
    <div
      className={`flex items-center justify-center overflow-hidden rounded-xl border border-border/60 bg-muted/30 transition-all ${
        compact
          ? 'aspect-video w-full'
          : 'aspect-square w-full sm:aspect-auto sm:h-44 sm:w-44 sm:shrink-0'
      }`}
    >
      {url && failedUrl !== url ? (
        // Public media is dynamic and already approved by the API. Native img supports graceful onError without an unbounded Next image host allowlist.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={media?.altText ?? ''}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-full w-full object-contain p-2 transition-transform duration-300 hover:scale-105"
          onError={() => setFailedUrl(url)}
        />
      ) : (
        <span className="flex flex-col items-center gap-2 p-4 text-center text-xs text-text-muted">
          <ImageIcon aria-hidden className="size-6 text-primary/60" />
          <span className="font-medium">
            {compact ? 'Chủ đề từ vựng' : 'Chưa có hình ảnh'}
          </span>
        </span>
      )}
    </div>
  );
}

export function MediaAudio({
  media,
  headword,
}: {
  media: PublicMedia | null;
  headword: string;
}) {
  const url = approvedMediaUrl(media, 'AUDIO');
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (!url || failedUrl === url)
    return (
      <p className="flex items-center text-xs text-text-muted">
        <VolumeX aria-hidden className="mr-1.5 size-4 text-text-muted" />
        <span>
          {failedUrl ? 'Không thể tải âm thanh.' : 'Chưa có âm thanh'}
        </span>
      </p>
    );
  return (
    <div className="space-y-1.5 rounded-xl border border-border/60 bg-surface/70 p-2.5">
      <audio
        key={url}
        controls
        preload="none"
        src={url}
        aria-label={`Nghe phát âm ${headword}`}
        className="h-10 w-full max-w-full"
        onError={() => setFailedUrl(url)}
      >
        Trình duyệt chưa hỗ trợ âm thanh.
      </audio>
      {(media?.locale || media?.accent) && (
        <p className="px-1 text-[11px] text-text-muted">
          {[media.locale, media.accent].filter(Boolean).join(' · ')}
        </p>
      )}
    </div>
  );
}

export function MediaCredit({ media }: { media: PublicMedia | null }) {
  if (!media || ![media.attribution, media.source, media.license].some(Boolean))
    return null;
  return (
    <p className="break-all text-xs text-text-muted opacity-80">
      Nguồn:{' '}
      {[media.attribution, media.source, media.license]
        .filter(Boolean)
        .join(' · ')}
    </p>
  );
}
