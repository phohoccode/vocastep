'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Loader2,
  AlertCircle,
  Music,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/components/auth-provider';
import { uploadApi } from '@/lib/media-upload';
import type { AdminMedia } from '@/lib/admin-types';
import { safeMediaUrl } from './admin-controls';

interface AdminAudioPlayerProps {
  media?: AdminMedia | null;
  directUrl?: string | null;
  label?: string;
  compact?: boolean;
  className?: string;
}

export function AdminAudioPlayer({
  media,
  directUrl,
  label = 'Phát âm',
  compact = false,
  className = '',
}: AdminAudioPlayerProps) {
  const { session } = useAuth();
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const initialDirect = directUrl
    ? safeMediaUrl(directUrl) ?? directUrl
    : media?.publicUrl
      ? safeMediaUrl(media.publicUrl) ?? media.publicUrl
      : null;

  const [resolvedUrl, setResolvedUrl] = useState<string | null>(initialDirect);
  const [loadingUrl, setLoadingUrl] = useState<boolean>(() => !initialDirect && !!media?.storageProvider);
  const [urlError, setUrlError] = useState<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [audioError, setAudioError] = useState(false);

  // Fetch signed preview URL if private managed asset
  useEffect(() => {
    if (resolvedUrl) return;
    if (!media?.id || !media.storageProvider) return;

    let active = true;

    session
      .authenticated((token) => uploadApi.preview(token, media.id))
      .then((res) => {
        if (!active) return;
        if (res.data.url) {
          setResolvedUrl(res.data.url);
          setUrlError(null);
        } else {
          setUrlError('Máy chủ không cung cấp liên kết xem trước.');
        }
      })
      .catch((err) => {
        if (!active) return;
        setUrlError(
          err instanceof Error
            ? err.message
            : 'Không thể lấy URL xem trước riêng tư.',
        );
      })
      .finally(() => {
        if (active) setLoadingUrl(false);
      });

    return () => {
      active = false;
    };
  }, [media?.id, media?.storageProvider, resolvedUrl, session]);

  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
    } else {
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          setAudioError(true);
          setIsPlaying(false);
        });
    }
  };

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
    }
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration || 0);
      setAudioError(false);
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = Number(e.target.value);
    setCurrentTime(time);
    if (audioRef.current) {
      audioRef.current.currentTime = time;
    }
  };

  const toggleMute = () => {
    if (audioRef.current) {
      audioRef.current.muted = !isMuted;
      setIsMuted(!isMuted);
    }
  };

  const retryLoad = () => {
    setAudioError(false);
    setUrlError(null);
    setLoadingUrl(true);
    setResolvedUrl(null);
  };

  const formatTime = (secs: number) => {
    if (Number.isNaN(secs) || !Number.isFinite(secs)) return '0:00';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  // Compact Mode (used inside lists or picker rows)
  if (compact) {
    return (
      <div className={`inline-flex items-center gap-2 ${className}`}>
        {resolvedUrl && (
          <audio
            ref={audioRef}
            src={resolvedUrl}
            preload="metadata"
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            onEnded={() => {
              setIsPlaying(false);
              setCurrentTime(0);
            }}
            onTimeUpdate={handleTimeUpdate}
            onLoadedMetadata={handleLoadedMetadata}
            onError={() => setAudioError(true)}
          />
        )}

        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={loadingUrl || (!resolvedUrl && !media?.storageProvider)}
          onClick={togglePlay}
          aria-label={isPlaying ? `Tạm dừng nghe ${label}` : `Nghe thử ${label}`}
          className="h-8 gap-1.5 px-2.5 text-xs font-medium"
        >
          {loadingUrl ? (
            <Loader2 className="size-3.5 animate-spin text-primary" />
          ) : isPlaying ? (
            <Pause className="size-3.5 text-primary fill-primary" />
          ) : (
            <Play className="size-3.5 text-primary fill-primary" />
          )}
          <span>{isPlaying ? 'Tạm dừng' : 'Nghe thử'}</span>
        </Button>

        {duration > 0 && (
          <span className="text-[11px] font-mono text-text-muted">
            {formatTime(currentTime)} / {formatTime(duration)}
          </span>
        )}

        {audioError && (
          <span className="text-[10px] text-error flex items-center gap-1">
            <AlertCircle className="size-3" />
            <span>Lỗi phát</span>
          </span>
        )}
      </div>
    );
  }

  // Full / Card Mode
  return (
    <div
      className={`rounded-xl border border-border/70 bg-surface/90 p-3.5 shadow-xs transition-all ${className}`}
    >
      {resolvedUrl && (
        <audio
          ref={audioRef}
          src={resolvedUrl}
          preload="metadata"
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
          onEnded={() => {
            setIsPlaying(false);
            setCurrentTime(0);
          }}
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={handleLoadedMetadata}
          onError={() => setAudioError(true)}
        />
      )}

      {loadingUrl ? (
        <div className="flex items-center gap-2.5 py-2 text-xs text-text-muted">
          <Loader2 className="size-4 animate-spin text-primary" />
          <span>Đang tạo bản nghe thử an toàn...</span>
        </div>
      ) : urlError ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-error">
          <span className="flex items-center gap-1.5">
            <AlertCircle className="size-4 shrink-0" />
            <span>{urlError}</span>
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={retryLoad}
            className="h-7 text-xs"
          >
            <RotateCcw className="size-3 mr-1" />
            Thử lại
          </Button>
        </div>
      ) : audioError ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-error">
          <span className="flex items-center gap-1.5">
            <AlertCircle className="size-4 shrink-0" />
            <span>Không thể phát tệp âm thanh. Định dạng có thể không hỗ trợ.</span>
          </span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={retryLoad}
            className="h-7 text-xs"
          >
            <RotateCcw className="size-3 mr-1" />
            Thử lại
          </Button>
        </div>
      ) : (
        <div className="space-y-2">
          {/* Main Controls Row */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={togglePlay}
              disabled={!resolvedUrl}
              aria-label={isPlaying ? `Tạm dừng ${label}` : `Phát ${label}`}
              className="size-9 min-w-9 min-h-9 aspect-square rounded-full bg-primary text-primary-foreground hover:bg-primary-hover disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center p-0 shadow-xs shrink-0 transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 active:scale-95 cursor-pointer"
            >
              {isPlaying ? (
                <Pause className="size-4 fill-primary-foreground shrink-0" aria-hidden />
              ) : (
                <Play className="size-4 fill-primary-foreground ml-0.5 shrink-0" aria-hidden />
              )}
            </button>

            {/* Progress / Timeline slider */}
            <div className="flex-1 space-y-1">
              <input
                type="range"
                min={0}
                max={duration || 100}
                value={currentTime}
                disabled={!resolvedUrl || !duration}
                onChange={handleSeek}
                aria-label={`Tiến trình âm thanh ${label}`}
                className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-muted accent-primary focus:outline-hidden disabled:opacity-50"
              />
              <div className="flex justify-between text-[11px] font-mono text-text-muted">
                <span>{formatTime(currentTime)}</span>
                <span>{duration ? formatTime(duration) : '--:--'}</span>
              </div>
            </div>

            {/* Mute button */}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={toggleMute}
              disabled={!resolvedUrl}
              aria-label={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              className="size-8 p-0 text-text-muted hover:text-foreground shrink-0"
            >
              {isMuted ? (
                <VolumeX className="size-4 text-error" />
              ) : (
                <Volume2 className="size-4" />
              )}
            </Button>
          </div>

          {!resolvedUrl && !media?.storageProvider && (
            <p className="text-[11px] text-text-muted flex items-center gap-1.5">
              <Music className="size-3.5 opacity-60" />
              <span>Chưa có đường dẫn phát âm trực tiếp.</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
