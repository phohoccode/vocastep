export const canonicalAudioTypes = [
  'audio/mpeg',
  'audio/wav',
  'audio/ogg',
  'audio/mp4',
];
export const audioTypes = [...canonicalAudioTypes, 'audio/x-m4a'];
/** The ticket's Content-Type, object metadata and stored asset always use the canonical MIME. */
export function canonicalAudioMime(mime: string): string {
  const value = mime.trim().toLowerCase();
  return value === 'audio/x-m4a' || value === 'audio/mp4' ? 'audio/mp4' : mime;
}
