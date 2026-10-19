import type { LearningActivityType } from '@/lib/types';

export const ACTIVITY_TYPE_LABELS: Record<LearningActivityType, string> = {
  AUDIO_TO_WORD: 'Nghe chọn từ',
  WORD_TO_IMAGE: 'Từ sang hình ảnh',
  AUDIO_TO_IMAGE: 'Nghe chọn hình ảnh',
  FILL_IN: 'Điền từ ngữ cảnh',
  DICTATION: 'Nghe viết chính tả',
};

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return '—';
    return new Intl.DateTimeFormat('vi-VN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(d);
  } catch {
    return '—';
  }
}

export function formatDateOnly(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return '—';
    return new Intl.DateTimeFormat('vi-VN', {
      dateStyle: 'medium',
    }).format(d);
  } catch {
    return '—';
  }
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return `${Number(value.toFixed(1))}%`;
}
