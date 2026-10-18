import { CEFR_CODES, type CefrCode } from './types';

const KEY = 'vocastep.target-level';

export function isCefrCode(value: unknown): value is CefrCode {
  return (
    typeof value === 'string' &&
    (CEFR_CODES as readonly string[]).includes(value)
  );
}

export function readLevelPreference(): CefrCode | null {
  if (typeof window === 'undefined') return null;
  try {
    const value = window.localStorage.getItem(KEY);
    return isCefrCode(value) ? value : null;
  } catch {
    return null;
  }
}

export function writeLevelPreference(value: CefrCode): void {
  try {
    window.localStorage.setItem(KEY, value);
  } catch {
    // Private browsing or storage-disabled browsers can still use the journey in memory.
  }
}
