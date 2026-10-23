'use client';

import { useState, useEffect, useRef } from 'react';
import {
  Volume2,
  Sparkles,
  Play,
  Pause,
  Check,
  Loader2,
  AlertTriangle,
  Sliders,
  RotateCcw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/components/auth-provider';
import { primaryButton } from '@/components/ui';
import { adminMediaEnrichmentApi } from '@/lib/admin-media-enrichment-api';
import type {
  TTSProviderId,
  AudioLocale,
  TTSCapabilities,
} from '@/lib/admin-media-enrichment-contracts';
import type { AdminMedia } from '@/lib/admin-types';

export interface TTSGeneratorPanelProps {
  headword?: string;
  entryId?: string;
  onSelectMedia: (media: AdminMedia) => void | Promise<void>;
  onClose?: () => void;
}

const SPEED_OPTIONS = [
  { value: 0.8, label: '0.8x', note: 'Chậm' },
  { value: 0.9, label: '0.9x', note: 'Sơ cấp' },
  { value: 1.0, label: '1.0x', note: 'Chuẩn' },
  { value: 1.1, label: '1.1x', note: 'Nhanh' },
];

export function TTSGeneratorPanel({
  headword = '',
  entryId,
  onSelectMedia,
  onClose,
}: TTSGeneratorPanelProps) {
  const { session } = useAuth();
  const textToRead = headword.trim();

  const [capabilities, setCapabilities] = useState<TTSCapabilities | null>(null);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [locale, setLocale] = useState<AudioLocale>('en-GB');
  const [provider, setProvider] = useState<TTSProviderId>('GOOGLE_CLOUD');
  const [voiceId, setVoiceId] = useState<string>('en-GB-Neural2-B');
  const [speed, setSpeed] = useState<number>(1.0);

  const [generating, setGenerating] = useState(false);
  const [attaching, setAttaching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generatedResult, setGeneratedResult] = useState<{
    asset: AdminMedia;
    previewUrl?: string;
    voiceId: string;
    locale: string;
    accent: string;
  } | null>(null);

  // Audio Playback state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackProgress, setPlaybackProgress] = useState(0);
  const [currentTimeFormatted, setCurrentTimeFormatted] = useState('0:00');
  const [durationFormatted, setDurationFormatted] = useState('0:00');

  // Load TTS options
  useEffect(() => {
    let active = true;
    session
      .authenticated((token) => adminMediaEnrichmentApi.getTTSOptions(token))
      .then((opts) => {
        if (!active) return;
        setCapabilities(opts);
        if (opts.defaultProvider) setProvider(opts.defaultProvider);
        if (opts.defaultLocale) setLocale(opts.defaultLocale);
        const matchingVoice = opts.voices.find(
          (v) => v.locale === opts.defaultLocale && v.provider === opts.defaultProvider,
        );
        if (matchingVoice) setVoiceId(matchingVoice.id);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Không thể tải cấu hình bộ tổng hợp giọng đọc TTS.',
        );
      })
      .finally(() => {
        if (active) setLoadingOptions(false);
      });

    return () => {
      active = false;
    };
  }, [session]);

  // Filter available voices based on selected locale and provider
  const availableVoices = (capabilities?.voices || []).filter((v) => {
    const localeMatch = v.locale === locale;
    const providerMatch = !provider || v.provider === provider;
    return localeMatch && providerMatch;
  });

  // Derive effective voice id without calling setState in an effect
  const effectiveVoiceId = availableVoices.some((v) => v.id === voiceId)
    ? voiceId
    : (availableVoices[0]?.id ?? voiceId);

  const selectedVoice = capabilities?.voices.find((v) => v.id === effectiveVoiceId);

  // Synthesize TTS
  const handleGenerate = async () => {
    if (!textToRead) return;
    setGenerating(true);
    setError(null);
    setIsPlaying(false);

    try {
      const idempotencyKey =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `tts-${Date.now()}`;

      const result = await session.authenticated((token) =>
        adminMediaEnrichmentApi.generateTTS(token, {
          key: idempotencyKey,
          entryId: entryId || 'temp-entry',
          text: textToRead,
          locale,
          voiceId: effectiveVoiceId,
          provider,
          speed,
        }),
      );

      setGeneratedResult({
        asset: result.asset,
        previewUrl: result.previewUrl || result.asset.publicUrl || undefined,
        voiceId: result.voiceId,
        locale: result.locale,
        accent: result.accent,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Lỗi khi tạo phát âm TTS. Vui lòng kiểm tra lại dịch vụ phát âm hoặc hạn ngạch.',
      );
    } finally {
      setGenerating(false);
    }
  };

  // Audio Playback Handlers
  const togglePlay = () => {
    if (!audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setIsPlaying(false);
    } else {
      void audioRef.current.play();
      setIsPlaying(true);
    }
  };

  const formatSeconds = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const secs = Math.floor(sec % 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const handleTimeUpdate = () => {
    if (!audioRef.current) return;
    const curr = audioRef.current.currentTime;
    const dur = audioRef.current.duration || 1;
    setPlaybackProgress((curr / dur) * 100);
    setCurrentTimeFormatted(formatSeconds(curr));
  };

  const handleLoadedMetadata = () => {
    if (!audioRef.current) return;
    setDurationFormatted(formatSeconds(audioRef.current.duration || 0));
  };

  const handleEnded = () => {
    setIsPlaying(false);
    setPlaybackProgress(0);
    setCurrentTimeFormatted('0:00');
  };

  const handleAttach = async () => {
    if (!generatedResult) return;
    setAttaching(true);
    try {
      await onSelectMedia(generatedResult.asset);
      if (onClose) onClose();
    } finally {
      setAttaching(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header title */}
      <div className="flex items-center justify-between pb-1">
        <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
          <Sparkles className="size-4 text-primary" aria-hidden />
          <span>Tạo âm thanh phát âm chuẩn bản ngữ (TTS)</span>
        </h3>
      </div>

      {/* Context Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/20 px-3.5 py-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Volume2 className="size-4" aria-hidden />
          </div>
          <div className="min-w-0 flex items-baseline gap-2">
            <span className="text-xs text-text-muted shrink-0">Từ cần phát âm:</span>
            <span className="text-sm font-bold text-foreground truncate">
              {textToRead || 'Chưa có từ'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="text-[11px] text-text-muted hidden sm:inline">
            Gắn trực tiếp vào Entry từ vựng
          </span>
        </div>
      </div>

      {/* Voice & Provider Configuration Form */}
      <div className="rounded-xl border border-border/80 bg-surface p-4 sm:p-5 shadow-xs space-y-4">
        {/* Row 1: Select dropdowns */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {/* Provider */}
          <div className="space-y-1.5">
            <label
              htmlFor="tts-provider-select"
              className="block text-xs font-semibold text-foreground"
            >
              Nhà cung cấp giọng đọc:
            </label>
            <NativeSelect
              id="tts-provider-select"
              value={provider}
              onChange={(e) => setProvider(e.target.value as TTSProviderId)}
              className="w-full text-xs h-9 bg-surface"
              disabled={loadingOptions || generating || (capabilities?.providers.length ?? 0) === 0}
            >
              {(capabilities?.providers || []).length > 0 ? (
                capabilities?.providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))
              ) : (
                <option value="">(Chưa có nhà cung cấp)</option>
              )}
            </NativeSelect>
          </div>

          {/* Locale / Accent */}
          <div className="space-y-1.5">
            <label
              htmlFor="tts-locale-select"
              className="block text-xs font-semibold text-foreground"
            >
              Chuẩn ngôn ngữ / Giọng điệu:
            </label>
            <NativeSelect
              id="tts-locale-select"
              value={locale}
              onChange={(e) => setLocale(e.target.value as AudioLocale)}
              className="w-full text-xs h-9 bg-surface"
              disabled={loadingOptions || generating}
            >
              <option value="en-GB">Tiếng Anh - Anh (British / RP)</option>
              <option value="en-US">Tiếng Anh - Mỹ (American / GA)</option>
            </NativeSelect>
          </div>

          {/* Voice Model */}
          <div className="space-y-1.5">
            <label
              htmlFor="tts-voice-select"
              className="block text-xs font-semibold text-foreground"
            >
              Giọng đọc (Voice):
            </label>
            <NativeSelect
              id="tts-voice-select"
              value={effectiveVoiceId}
              onChange={(e) => setVoiceId(e.target.value)}
              className="w-full text-xs h-9 bg-surface"
              disabled={loadingOptions || generating || availableVoices.length === 0}
            >
              {availableVoices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} {v.isRecommended ? '★' : ''} ({v.gender === 'MALE' ? 'Nam' : 'Nữ'})
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>

        {/* Row 2: Speed Segmented Control & Action */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 pt-3 border-t border-border/50 items-end">
          {/* Playback speed segmented buttons */}
          <div className="sm:col-span-7 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-foreground flex items-center gap-1.5">
                <Sliders className="size-3 text-text-muted" aria-hidden />
                <span>Tốc độ phát âm:</span>
              </span>
              <span className="font-medium text-text-muted text-[11px]">
                {speed === 1.0
                  ? 'Chuẩn tự nhiên'
                  : speed < 1.0
                    ? 'Chậm (người mới)'
                    : 'Nhanh'}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1.5 p-1 bg-muted/40 rounded-lg border border-border/60">
              {SPEED_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  disabled={generating}
                  onClick={() => setSpeed(opt.value)}
                  className={`flex flex-col items-center justify-center py-1.5 px-2 text-xs rounded-md font-medium transition-all ${
                    speed === opt.value
                      ? 'bg-surface text-primary font-bold shadow-2xs border border-border/80'
                      : 'text-text-muted hover:text-foreground hover:bg-surface/50'
                  }`}
                >
                  <span className="text-xs leading-none">{opt.label}</span>
                  <span className="text-[10px] leading-tight opacity-75 font-normal">
                    {opt.note}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Synthesis CTA */}
          <div className="sm:col-span-5 flex flex-col justify-end space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-text-muted">
              <span>Ước tính: {textToRead.length} ký tự</span>
              <span>Thời gian: ~1-2s</span>
            </div>

            <Button
              type="button"
              disabled={generating || !textToRead || availableVoices.length === 0}
              onClick={() => void handleGenerate()}
              className={`${primaryButton} w-full text-xs h-9 font-semibold gap-1.5 shadow-xs`}
            >
              {generating ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  <span>Đang tổng hợp giọng đọc...</span>
                </>
              ) : (
                <>
                  <Sparkles className="size-3.5" aria-hidden />
                  <span>Tạo bản nghe thử (Synthesize Audio)</span>
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Small subtle tip */}
        <p className="text-[11px] text-text-muted leading-relaxed">
          * Không tự động phát sinh âm thanh khi gõ phím để tối ưu hạn ngạch API.
        </p>
      </div>

      {/* Error Message */}
      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
          <AlertTriangle className="size-4 mt-0.5 shrink-0" aria-hidden />
          <div className="space-y-1 flex-1">
            <p className="font-semibold">{error}</p>
            <p className="text-[11px] opacity-90">
              Vui lòng kiểm tra kết nối mạng hoặc thử chuyển sang nhà cung cấp / giọng đọc khác.
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void handleGenerate()}
            className="h-7 text-xs text-destructive hover:bg-destructive/20 gap-1"
          >
            <RotateCcw className="size-3" />
            <span>Thử lại</span>
          </Button>
        </div>
      )}

      {/* Audition & Review Card */}
      {generatedResult && (
        <div className="space-y-3.5 rounded-xl border border-primary/30 bg-primary/5 p-4 shadow-xs">
          {/* Card Header */}
          <div className="flex items-center justify-between border-b border-primary/15 pb-2.5">
            <div className="flex items-center gap-2">
              <span className="flex size-2 rounded-full bg-emerald-500 animate-pulse" />
              <h5 className="text-xs font-bold text-foreground">
                Đã tạo thành công bản thu cho “{textToRead}”
              </h5>
              <Badge
                variant="secondary"
                className="border-amber-300 bg-amber-500/15 text-amber-800 text-[10px] font-semibold"
              >
                Bản nháp (DRAFT)
              </Badge>
            </div>
            <span className="font-mono text-[10px] text-text-muted">
              ID: {generatedResult.asset.id}
            </span>
          </div>

          {/* Modern Audio Player Bar */}
          <div className="flex items-center gap-3 rounded-xl border border-border/60 bg-surface p-3 shadow-2xs">
            {generatedResult.previewUrl && (
              <audio
                ref={audioRef}
                src={generatedResult.previewUrl}
                onTimeUpdate={handleTimeUpdate}
                onLoadedMetadata={handleLoadedMetadata}
                onEnded={handleEnded}
                preload="auto"
              />
            )}

            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Tạm dừng phát âm' : 'Phát âm nghe thử'}
              className="size-9 min-w-9 min-h-9 aspect-square rounded-full bg-primary text-primary-foreground hover:bg-primary-hover flex items-center justify-center shrink-0 shadow-xs transition-colors focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 active:scale-95 cursor-pointer"
            >
              {isPlaying ? (
                <Pause className="size-4 fill-current shrink-0" aria-hidden />
              ) : (
                <Play className="size-4 fill-current ml-0.5 shrink-0" aria-hidden />
              )}
            </button>

            {/* Track & Time */}
            <div className="flex-1 space-y-1">
              <div className="flex items-center justify-between text-[11px] text-text-muted">
                <span className="font-medium text-foreground">
                  {isPlaying ? 'Đang phát...' : 'Nhấn để nghe thử phát âm'}
                </span>
                <span className="font-mono text-[10px]">
                  {currentTimeFormatted} / {durationFormatted}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-primary transition-all duration-100 rounded-full"
                  style={{ width: `${playbackProgress}%` }}
                />
              </div>
            </div>
          </div>

          {/* Provenance Metadata Pills */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-text-muted px-1">
            <div>
              <span className="font-medium text-foreground">Giọng đọc:</span>{' '}
              {selectedVoice?.name || generatedResult.voiceId}
            </div>
            <div>
              <span className="font-medium text-foreground">Chuẩn:</span> {generatedResult.locale} (
              {generatedResult.accent})
            </div>
            <div>
              <span className="font-medium text-foreground">Nguồn:</span>{' '}
              {generatedResult.asset.source || 'TTS Engine'}
            </div>
            <div>
              <span className="font-medium text-foreground">Bản quyền:</span> Dùng cho học viên
              VocaStep
            </div>
          </div>

          {/* Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-primary/15">
            <p className="text-[11px] text-text-muted">
              Tệp được lưu dạng <strong>Bản nháp (DRAFT)</strong> và sẵn sàng liên kết.
            </p>

            <Button
              type="button"
              disabled={attaching}
              onClick={() => void handleAttach()}
              className={`${primaryButton} text-xs h-8 px-4 font-semibold gap-1.5`}
            >
              {attaching ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Check className="size-3.5" />
              )}
              <span>Gắn audio này vào mục từ “{textToRead}”</span>
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

