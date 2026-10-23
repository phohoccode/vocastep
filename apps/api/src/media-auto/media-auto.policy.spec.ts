import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import {
  AutoStartDto,
  AutoItemsQuery,
  AutoEmptyDto,
  AutoAttachDto,
} from './media-auto.dto';
import { imageContextValid } from './media-auto.coverage';
import { digest } from '../media-enrichment/media-enrichment.service';

const valid = {
  revision: 'a'.repeat(64),
  modes: ['TTS'],
  tts: {
    locale: 'en-US',
    voice: 'en-US-Standard-A',
    speakingRate: 1,
    format: 'MP3',
    confirmRights: true,
  },
  maxReservedCharacters: 1000,
};
const options = {
  whitelist: true,
  forbidNonWhitelisted: true,
  forbidUnknownValues: true,
};
describe('07Q untrusted batch input and immutable image context', () => {
  it('accepts explicit consent with a bounded character ceiling', () => {
    expect(validateSync(plainToInstance(AutoStartDto, valid), options)).toEqual(
      [],
    );
  });
  it.each([
    { modes: ['TTS', 'TTS'] },
    { modes: ['OPENAI'] },
    { modes: [] },
    { revision: 'bad' },
    { maxReservedCharacters: -1 },
    { maxReservedCharacters: '1000' },
    { tts: { ...valid.tts, confirmRights: false } },
    { tts: { ...valid.tts, voice: 'vi-VN-Standard-A' } },
    { tts: { ...valid.tts, entryId: 'client-selected-entry' } },
    { tts: { ...valid.tts, text: 'client-selected-text' } },
    { role: 'ADMIN' },
  ])(
    'rejects invalid modes, privilege/target/text injection or consent: %j',
    (patch) => {
      expect(
        validateSync(
          plainToInstance(AutoStartDto, { ...valid, ...patch }),
          options,
        ).length,
      ).toBeGreaterThan(0);
    },
  );
  it.each([
    { limit: '51' },
    { page: '0' },
    { limit: ['20', '50'] },
    { status: 'RUNNING' },
  ])('rejects invalid pagination/filter: %j', (input) => {
    expect(
      validateSync(plainToInstance(AutoItemsQuery, input), options).length,
    ).toBeGreaterThan(0);
  });
  it('permits {} process/retry bodies while rejecting injected properties', () => {
    expect(validateSync(plainToInstance(AutoEmptyDto, {}), options)).toEqual(
      [],
    );
    expect(
      validateSync(plainToInstance(AutoEmptyDto, { role: 'ADMIN' }), options)
        .length,
    ).toBeGreaterThan(0);
  });
  it('rejects remote URL and cross-target fields from attach', () => {
    expect(
      validateSync(
        plainToInstance(AutoAttachDto, {
          mediaAssetId: 'asset',
          expectedRevision: 'a'.repeat(64),
          targetId: 'other',
          url: 'https://attacker.example',
        }),
        options,
      ).length,
    ).toBeGreaterThan(0);
  });
  it('old image provenance cannot survive changed meaning even if the same Sense ID is retained', () => {
    const input = { context: digest(['bank', 'bờ sông', 'river bank']) };
    expect(imageContextValid(input, 'bank', 'bờ sông', 'river bank')).toBe(
      true,
    );
    expect(
      imageContextValid(input, 'bank', 'ngân hàng', 'financial bank'),
    ).toBe(false);
    expect(imageContextValid(undefined, 'bank', 'bờ sông', 'river bank')).toBe(
      false,
    );
  });
});
