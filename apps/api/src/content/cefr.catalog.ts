import { CefrLevel } from '../generated/prisma/enums';

export interface LevelMetadata {
  code: CefrLevel;
  label: string;
  sortOrder: number;
  description: string;
}
/** Product starting band plus the six principal CEFR levels; selection is a goal. */
export const CEFR_LEVELS: readonly Readonly<LevelMetadata>[] = Object.freeze(
  [
    {
      code: CefrLevel.PRE_A1,
      label: 'Pre-A1',
      sortOrder: 0,
      description: 'Start with a few familiar everyday words.',
    },
    {
      code: CefrLevel.A1,
      label: 'A1',
      sortOrder: 1,
      description: 'Build vocabulary for simple everyday needs.',
    },
    {
      code: CefrLevel.A2,
      label: 'A2',
      sortOrder: 2,
      description: 'Talk about familiar people, places and routines.',
    },
    {
      code: CefrLevel.B1,
      label: 'B1',
      sortOrder: 3,
      description: 'Express experiences and everyday opinions.',
    },
    {
      code: CefrLevel.B2,
      label: 'B2',
      sortOrder: 4,
      description: 'Explore ideas with more precise vocabulary.',
    },
    {
      code: CefrLevel.C1,
      label: 'C1',
      sortOrder: 5,
      description: 'Use flexible vocabulary for complex topics.',
    },
    {
      code: CefrLevel.C2,
      label: 'C2',
      sortOrder: 6,
      description: 'Explore subtle meanings and nuanced expression.',
    },
  ].map((level) => Object.freeze(level)),
);

export function levelMetadata(code: CefrLevel): Readonly<LevelMetadata> {
  const level = CEFR_LEVELS.find((item) => item.code === code);
  if (!level) throw new Error('Unknown persisted level');
  return level;
}
