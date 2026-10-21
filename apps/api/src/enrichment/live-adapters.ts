import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { DictionaryHttp } from './dictionary-http';
import { EnrichmentSettings } from './enrichment.settings';
import { EnrichmentException } from './enrichment.error';
import type { DictionaryProvider, Candidate } from './enrichment.types';
import { cambridgeSenses, plainText } from './provider-text';

export const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
function malformed(): never {
  throw new EnrichmentException('PROVIDER_MALFORMED');
}
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : malformed());
const firstText = (v: unknown, max = 500): string | undefined => {
  const s = typeof v === 'string' ? plainText(v) : undefined;
  return s && s.length <= max ? s : undefined;
};
const stringsFirst = (v: unknown) =>
  Array.isArray(v)
    ? firstText(v.find((x) => typeof x === 'string'))
    : undefined;
interface Mapped {
  id: string;
  providerSenseId: string;
  values: Candidate['values'];
}
const mapped = (id: string, values: Candidate['values']): Mapped => ({
  id: createHash('sha256').update(id).digest('hex').slice(0, 48),
  providerSenseId: plainText(id).slice(0, 500),
  values: Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  ),
});

@Injectable()
export class FreeDictionaryProvider implements DictionaryProvider {
  readonly id = 'FREE_DICTIONARY' as const;
  readonly dataset = 'free-dictionary-api-v2';
  constructor(
    private readonly settings: EnrichmentSettings,
    private readonly http: DictionaryHttp,
  ) {}
  get rights() {
    return this.settings.rights(this.id);
  }
  async lookup(word: string, signal: AbortSignal): Promise<unknown> {
    const raw = await this.http.get(
      this.id,
      this.settings.config.freeBaseUrl,
      `entries/en/${encodeURIComponent(word)}`,
      signal,
    );
    if (raw === null) return [];
    const output: Mapped[] = [];
    for (const [entryIndex, entry] of list(raw).entries()) {
      if (
        !isRecord(entry) ||
        typeof entry.word !== 'string' ||
        !Array.isArray(entry.meanings)
      )
        malformed();
      const phonetics = Array.isArray(entry.phonetics) ? entry.phonetics : [];
      const ipa =
        firstText(entry.phonetic, 120) ??
        phonetics
          .flatMap((p) =>
            isRecord(p) && typeof p.text === 'string'
              ? [firstText(p.text, 120)]
              : [],
          )
          .find(Boolean);
      for (const [posIndex, meaning] of entry.meanings.entries()) {
        if (!isRecord(meaning) || !Array.isArray(meaning.definitions))
          malformed();
        for (const [senseIndex, sense] of meaning.definitions.entries()) {
          if (!isRecord(sense)) malformed();
          output.push(
            mapped(
              `${encodeURIComponent(entry.word)}-entry-${entryIndex}-pos-${posIndex}-sense-${senseIndex}`,
              {
                headword: firstText(entry.word, 255),
                ipa,
                partOfSpeech: firstText(meaning.partOfSpeech, 60),
                definitionEn: firstText(sense.definition),
                exampleSentence: firstText(sense.example),
              },
            ),
          );
          if (output.length === 8) return output;
        }
      }
    }
    return output;
  }
}

@Injectable()
export class OxfordProvider implements DictionaryProvider {
  readonly id = 'OXFORD' as const;
  constructor(
    private readonly settings: EnrichmentSettings,
    private readonly http: DictionaryHttp,
  ) {}
  get dataset() {
    return `oxford-v2-${this.settings.config.oxford.language}`;
  }
  get rights() {
    return this.settings.rights(this.id);
  }
  async lookup(word: string, signal: AbortSignal): Promise<unknown> {
    const config = this.settings.config.oxford;
    const raw = await this.http.get(
      this.id,
      config.baseUrl,
      `entries/${config.language}/${encodeURIComponent(word.toLowerCase())}`,
      signal,
      { app_id: config.appId, app_key: config.appKey },
    );
    if (raw === null) return [];
    if (!isRecord(raw) || !Array.isArray(raw.results)) malformed();
    const output: Mapped[] = [];
    for (const [resultIndex, result] of raw.results.entries()) {
      if (!isRecord(result) || !Array.isArray(result.lexicalEntries))
        malformed();
      for (const [lexIndex, lex] of result.lexicalEntries.entries()) {
        if (!isRecord(lex) || !Array.isArray(lex.entries)) malformed();
        for (const [entryIndex, entry] of lex.entries.entries()) {
          if (!isRecord(entry)) malformed();
          const pronunciations: unknown[] = Array.isArray(entry.pronunciations)
            ? entry.pronunciations
            : Array.isArray(lex.pronunciations)
              ? lex.pronunciations
              : [];
          const ipa = pronunciations
            .flatMap((p) =>
              isRecord(p) && p.phoneticNotation === 'IPA'
                ? [firstText(p.phoneticSpelling, 120)]
                : [],
            )
            .find(Boolean);
          const walk = (
            senses: unknown[],
            trail: string,
            depth: number,
          ): void => {
            if (depth > 8) malformed();
            for (const [index, sense] of senses.entries()) {
              if (!isRecord(sense)) malformed();
              if (output.length >= 8) return;
              const identity = `${trail}-${index}`;
              const definition =
                stringsFirst(sense.definitions) ??
                stringsFirst(sense.shortDefinitions);
              if (
                definition ||
                !Array.isArray(sense.subsenses) ||
                !sense.subsenses.length
              )
                output.push(
                  mapped(
                    `${typeof result.id === 'string' ? result.id : resultIndex}-${lexIndex}-${entryIndex}-${typeof sense.id === 'string' ? sense.id : identity}`,
                    {
                      headword: firstText(lex.text ?? result.word, 255),
                      partOfSpeech: isRecord(lex.lexicalCategory)
                        ? firstText(
                            lex.lexicalCategory.text ?? lex.lexicalCategory.id,
                            60,
                          )
                        : undefined,
                      ipa,
                      definitionEn: definition,
                      exampleSentence: Array.isArray(sense.examples)
                        ? sense.examples
                            .flatMap((e) =>
                              isRecord(e) ? [firstText(e.text)] : [],
                            )
                            .find(Boolean)
                        : undefined,
                    },
                  ),
                );
              if (Array.isArray(sense.subsenses))
                walk(sense.subsenses, identity, depth + 1);
            }
          };
          if (entry.senses !== undefined)
            walk(list(entry.senses), `sense-${resultIndex}`, 0);
          if (output.length >= 8) return output;
        }
      }
    }
    return output;
  }
}

@Injectable()
export class CambridgeProvider implements DictionaryProvider {
  readonly id = 'CAMBRIDGE' as const;
  constructor(
    private readonly settings: EnrichmentSettings,
    private readonly http: DictionaryHttp,
  ) {}
  get dataset() {
    return `cambridge-${this.settings.config.cambridge.dictionaryCode}`;
  }
  get rights() {
    return this.settings.rights(this.id);
  }
  async lookup(word: string, signal: AbortSignal): Promise<unknown> {
    const config = this.settings.config.cambridge,
      headers = { accessKey: config.accessKey };
    const dictionaries = await this.http.get(
      this.id,
      config.baseUrl,
      'dictionaries',
      signal,
      headers,
      false,
    );
    const available = Array.isArray(dictionaries)
      ? dictionaries
      : isRecord(dictionaries)
        ? dictionaries.dictionaries
        : undefined;
    if (!Array.isArray(available)) malformed();
    if (
      !available.some(
        (item) =>
          isRecord(item) && item.dictionaryCode === config.dictionaryCode,
      )
    )
      throw new EnrichmentException('PROVIDER_PLAN_RESTRICTED');
    const prefix = `dictionaries/${encodeURIComponent(config.dictionaryCode)}`;
    const search = await this.http.get(
      this.id,
      config.baseUrl,
      `${prefix}/search?q=${encodeURIComponent(word)}&pagesize=3&pageindex=1`,
      signal,
      headers,
    );
    if (search === null) return [];
    if (
      !isRecord(search) ||
      !Array.isArray(search.results) ||
      search.dictionaryCode !== config.dictionaryCode
    )
      malformed();
    const output: Mapped[] = [];
    for (const result of search.results.slice(0, 3)) {
      if (
        !isRecord(result) ||
        typeof result.entryId !== 'string' ||
        !/^[A-Za-z0-9_.~-]{1,160}$/.test(result.entryId)
      )
        malformed();
      const entry = await this.http.get(
        this.id,
        config.baseUrl,
        `${prefix}/entries/${encodeURIComponent(result.entryId)}?format=html`,
        signal,
        headers,
      );
      if (entry === null) continue;
      if (
        !isRecord(entry) ||
        entry.entryId !== result.entryId ||
        (entry.dictionaryCode !== undefined &&
          entry.dictionaryCode !== config.dictionaryCode) ||
        typeof entry.entryContent !== 'string'
      )
        malformed();
      const senses = cambridgeSenses(entry.entryContent);
      for (const [index, sense] of senses.entries()) {
        output.push(
          mapped(`${result.entryId}-sense-${index}`, {
            ...sense,
            headword: firstText(entry.entryLabel ?? result.entryLabel, 255),
          }),
        );
        if (output.length >= 8) return output;
      }
    }
    return output;
  }
}
