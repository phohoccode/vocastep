'use client';

import { useState } from 'react';
import type { PublicMedia } from '@/lib/types';
import { Image as ImageIcon, VolumeX } from 'lucide-react';

export function approvedMediaUrl(
  media: PublicMedia | null,
  type: PublicMedia['type'],
): string | null {
  if (!media || media.type !== type) return null;
  try {
    const url = new URL(media.url);
    return url.protocol === 'https:' &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      (type !== 'IMAGE' || !!media.altText?.trim())
      ? url.href
      : null;
  } catch {
    return null;
  }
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
      className={`flex items-center justify-center overflow-hidden rounded-control bg-primary-soft ${compact ? 'aspect-video w-full' : 'aspect-square w-full sm:aspect-auto sm:w-36 sm:shrink-0'}`}
    >
      {url && failedUrl !== url ? (
        // Public media is dynamic and already approved by the API. Native img supports graceful onError without an unbounded Next image host allowlist.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={media?.altText ?? ''}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-full w-full object-contain"
          onError={() => setFailedUrl(url)}
        />
      ) : (
        <span className="flex flex-col items-center gap-2 p-4 text-center text-sm text-text-muted">
          <ImageIcon aria-hidden className="text-primary" />
          <span>{compact ? 'Chủ đề từ vựng' : 'Chưa có hình ảnh'}</span>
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
      <p className="text-sm text-text-muted">
        <VolumeX aria-hidden className="mr-1 inline" />
        {failedUrl ? 'Không thể tải âm thanh.' : 'Chưa có âm thanh'}
      </p>
    );
  return (
    <div className="space-y-2">
      <audio
        key={url}
        controls
        preload="none"
        src={url}
        aria-label={`Nghe phát âm ${headword}`}
        className="max-w-full"
        onError={() => setFailedUrl(url)}
      >
        Trình duyệt chưa hỗ trợ âm thanh.
      </audio>
      {(media?.locale || media?.accent) && (
        <p className="text-xs text-text-muted">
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
    <p className="break-words text-xs text-text-muted">
      Nguồn:{' '}
      {[media.attribution, media.source, media.license]
        .filter(Boolean)
        .join(' · ')}
    </p>
  );
}
