import type { Candidate } from './enrichment.types';
import { EnrichmentException } from './enrichment.error';

/** Output is inert plain text. Never return provider markup, URLs, event attributes or scripts. */
export function plainText(value: string): string {
  return value
    .replace(
      /<(script|style|iframe|object|svg|math)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,
      ' ',
    )
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(
      /&#(?:x([0-9a-f]{1,6})|(\d{1,7}));/gi,
      (
        _match: string,
        hex: string | undefined,
        decimal: string | undefined,
      ) => {
        const point = Number.parseInt(hex ?? decimal ?? '', hex ? 16 : 10);
        return point > 31 &&
          point <= 0x10ffff &&
          !(point >= 0xd800 && point <= 0xdfff)
          ? String.fromCodePoint(point)
          : ' ';
      },
    )
    .replace(
      /&(amp|lt|gt|quot|apos|nbsp);/gi,
      (_match: string, name: string) =>
        ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' })[
          name.toLowerCase()
        ] ?? ' ',
    )
    .replace(/[<>&]/g, ' ')
    .replace(/[\s\u007f]+/g, ' ')
    .trim()
    .normalize('NFC');
}
interface Node {
  tag: string;
  classes: string[];
  children: Node[];
  parts: (string | Node)[];
}
const voidTags = new Set([
  'br',
  'hr',
  'img',
  'input',
  'meta',
  'link',
  'source',
  'wbr',
]);
const forbidden = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'svg',
  'math',
  'audio',
  'video',
]);
/** Small bounded reader for documented HTML/XML entryContent; no DTD, network, entities or execution.
 * Unsupported markup returns headword-only candidates rather than inventing sense boundaries. */
export function cambridgeSenses(markup: string): Candidate['values'][] {
  if (markup.length > 200000 || /<!DOCTYPE|<!ENTITY/i.test(markup))
    throw new EnrichmentException('PROVIDER_MALFORMED');
  const root: Node = { tag: 'root', classes: [], children: [], parts: [] },
    stack = [root];
  const tokens = markup.match(/<!--[^]*?-->|<[^>]*>|[^<]+/g) ?? [];
  if (tokens.length > 10000)
    throw new EnrichmentException('PROVIDER_MALFORMED');
  for (const token of tokens) {
    const close = token.match(/^<\/\s*([a-z][a-z0-9:-]*)\s*>$/i);
    if (close) {
      const index = stack.map((n) => n.tag).lastIndexOf(close[1].toLowerCase());
      if (index > 0) stack.length = index;
      continue;
    }
    const open = token.match(/^<\s*([a-z][a-z0-9:-]*)\b([^]*)>$/i);
    if (open) {
      const tag = open[1].toLowerCase(),
        classes =
          open[2].match(/\bclass\s*=\s*(["'])(.*?)\1/i)?.[2].split(/\s+/) ?? [];
      const node: Node = { tag, classes, children: [], parts: [] };
      stack[stack.length - 1].children.push(node);
      stack[stack.length - 1].parts.push(node);
      if (!voidTags.has(tag) && !/\/\s*>$/.test(token)) stack.push(node);
      if (stack.length > 64)
        throw new EnrichmentException('PROVIDER_MALFORMED');
    } else if (!token.startsWith('<'))
      stack[stack.length - 1].parts.push(token);
  }
  const text = (node: Node): string =>
    forbidden.has(node.tag)
      ? ''
      : plainText(
          node.parts
            .map((part) => (typeof part === 'string' ? part : text(part)))
            .join(' '),
        );
  const matches = (node: Node, names: string[]) =>
    names.includes(node.tag) || node.classes.some((c) => names.includes(c));
  const descendants = (node: Node, names: string[]): Node[] =>
    forbidden.has(node.tag)
      ? []
      : node.children.flatMap((child) =>
          matches(child, names) ? [child] : descendants(child, names),
        );
  const groups = descendants(root, ['sense', 'sense-block', 'dsense']);
  const scopes = groups.length ? groups : [root];
  const output: Candidate['values'][] = [];
  for (const group of scopes) {
    const definitions = descendants(group, ['def', 'definition', 'ddef_d']);
    const positions = descendants(group, ['pos', 'dpos']);
    const globalPositions = descendants(root, ['pos', 'dpos']);
    const pos =
      positions.length === 1
        ? positions[0]
        : globalPositions.length === 1
          ? globalPositions[0]
          : undefined;
    const pronunciations = descendants(group, ['ipa']),
      globalPronunciations = descendants(root, ['ipa']);
    const ipa =
      pronunciations.length === 1
        ? pronunciations[0]
        : globalPronunciations.length === 1
          ? globalPronunciations[0]
          : undefined;
    // A CEFR badge in arbitrary markup is deliberately not treated as licensed sense evidence.
    for (const definition of definitions.slice(0, 8)) {
      const gloss = text(definition),
        example =
          definitions.length === 1
            ? descendants(group, ['example', 'eg', 'deg'])[0]
            : undefined;
      if (gloss && gloss.length <= 500)
        output.push({
          definitionEn: gloss,
          ...(pos && text(pos).length <= 60 ? { partOfSpeech: text(pos) } : {}),
          ...(ipa && text(ipa).length <= 120 ? { ipa: text(ipa) } : {}),
          ...(example && text(example).length <= 500
            ? { exampleSentence: text(example) }
            : {}),
        });
      if (output.length === 8) return output;
    }
  }
  return output.length ? output : [{}];
}
