import type { EditorialTopic } from '../admin/publication.service';
import { digest } from '../media-enrichment/media-enrichment.service';

/** Exact editorial revision; storage observations belong to the overall plan. */
export function targetRevision(
  topic: EditorialTopic,
  type: 'IMAGE' | 'AUDIO',
  targetId: string,
): string {
  const links = topic.vocabulary.filter((l) =>
    type === 'IMAGE'
      ? l.vocabularySenseId === targetId
      : l.vocabularySense.entryId === targetId,
  );
  return digest([
    topic.id,
    topic.status,
    topic.updatedAt,
    topic.cefrLevel,
    ...links.map((l) => {
      const s = l.vocabularySense,
        e = s.entry;
      return [
        l.displayOrder,
        l.note,
        s.id,
        s.updatedAt,
        s.status,
        s.meaningVi,
        s.definitionEn,
        s.cefrLevel,
        e.id,
        e.updatedAt,
        e.status,
        e.headword,
        s.imageMediaId,
        e.pronunciationAudioId,
      ];
    }),
  ]);
}
