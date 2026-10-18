import type { PrismaClient } from '../generated/prisma/client';
import { requireMatchingLevel } from './content.service';

/** Illustrative development assignments, not an authoritative CEFR word list. */
export async function seedContent(
  client: PrismaClient,
  namespace = 'dev-starter',
) {
  if (!/^[a-z0-9-]{1,18}$/.test(namespace))
    throw new Error('Invalid seed namespace.');
  return client.$transaction(async (tx) => {
    let created = 0;
    for (const sample of [
      {
        suffix: 'basics',
        level: 'A1' as const,
        title: 'Everyday light',
        meaning: 'ánh sáng',
        example: 'Turn on the light.',
      },
      {
        suffix: 'materials',
        level: 'B1' as const,
        title: 'Describing materials',
        meaning: 'nhẹ; không nặng',
        example: 'This bag is light.',
      },
    ]) {
      const slug = `${namespace}-${sample.suffix}`;
      // Never change an existing editor-owned topic or rebuild its associations.
      if (await tx.topic.findUnique({ where: { slug } })) continue;
      const entry = await tx.vocabularyEntry.upsert({
        where: { normalizedHeadword: 'light' },
        update: {},
        create: { headword: 'light', normalizedHeadword: 'light' },
      });
      const sense = await tx.vocabularySense.upsert({
        where: {
          entryId_cefrLevel_meaningVi: {
            entryId: entry.id,
            cefrLevel: sample.level,
            meaningVi: sample.meaning,
          },
        },
        update: {},
        create: {
          entryId: entry.id,
          cefrLevel: sample.level,
          meaningVi: sample.meaning,
          exampleSentence: sample.example,
          status: 'DRAFT',
        },
      });
      const topic = await tx.topic.create({
        data: {
          slug,
          title: sample.title,
          cefrLevel: sample.level,
          status: 'DRAFT',
          description:
            'Illustrative development draft. CEFR assignment and media require editorial review.',
        },
      });
      requireMatchingLevel(topic.cefrLevel, sense.cefrLevel);
      await tx.topicVocabulary.create({
        data: {
          topicId: topic.id,
          vocabularySenseId: sense.id,
          displayOrder: 0,
        },
      });
      created++;
    }
    return { created };
  });
}
