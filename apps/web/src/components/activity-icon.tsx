import { Headphones, Image, Keyboard, PencilLine, Volume2 } from 'lucide-react';
import type { LearningActivityType } from '@/lib/types';

export function ActivityIcon({
  type,
  className,
}: {
  type: LearningActivityType;
  className?: string;
}) {
  const Icon = {
    AUDIO_TO_WORD: Headphones,
    WORD_TO_IMAGE: Image,
    AUDIO_TO_IMAGE: Volume2,
    FILL_IN: PencilLine,
    DICTATION: Keyboard,
  }[type];
  return <Icon aria-hidden className={className ?? 'text-primary size-4'} />;
}
