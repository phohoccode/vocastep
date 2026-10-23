import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Self-generated CC0 tones; never a provider recording. See fixtures/media/README.md. */
export const audioFixture = (name: string): Buffer => {
  if (!/^[a-z0-9-]+\.(m4a|mp4|mp3|wav|ogg)$/.test(name))
    throw new Error('Invalid fixture name');
  return readFileSync(resolve(__dirname, '../fixtures/media', name));
};
