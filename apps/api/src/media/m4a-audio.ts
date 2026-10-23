/**
 * Conservative ISO-BMFF audio validator, not a decoder. Accepts self-contained,
 * non-fragmented, single-track AAC-LC (mp4a.40.2), mono/stereo M4A only.
 * Box/sample-entry/descriptor references and fixture provenance: MEDIA_STORAGE.md.
 * Unknown tracks, encryption, codec configurations and inconsistent tables fail closed.
 */
export type M4aIssue =
  | 'UPLOAD_INVALID_AUDIO_CONTENT'
  | 'UPLOAD_AUDIO_ONLY_REQUIRED'
  | 'UPLOAD_UNSUPPORTED_AUDIO_CODEC';
class InvalidM4a extends Error {
  constructor(readonly code: M4aIssue = 'UPLOAD_INVALID_AUDIO_CONTENT') {
    super(code);
  }
}
interface Box {
  type: string;
  data: number;
  end: number;
}
const requireValid = (valid: boolean, code?: M4aIssue): void => {
  if (!valid) throw new InvalidM4a(code);
};
const MAX_SAMPLES = 1_000_000;

export function m4aIssue(bytes: Buffer): M4aIssue | null {
  try {
    let budget = 20_000;
    const boxes = (start: number, end: number): Box[] => {
      const result: Box[] = [];
      while (start < end) {
        requireValid(--budget >= 0 && end - start >= 8);
        const length = bytes.readUInt32BE(start);
        let header = 8,
          size = length;
        if (length === 1) {
          requireValid(end - start >= 16);
          const large = bytes.readBigUInt64BE(start + 8);
          requireValid(large <= BigInt(end - start));
          size = Number(large);
          header = 16;
        } else if (length === 0) {
          requireValid(
            end === bytes.length &&
              bytes.toString('latin1', start + 4, start + 8) === 'mdat',
          );
          size = end - start;
        }
        requireValid(size >= header && size <= end - start);
        result.push({
          type: bytes.toString('latin1', start + 4, start + 8),
          data: start + header,
          end: start + size,
        });
        start += size;
      }
      return result;
    };
    const one = (list: Box[], type: string): Box => {
      const found = list.filter((box) => box.type === type);
      requireValid(found.length === 1);
      return found[0];
    };
    const children = (box: Box) => boxes(box.data, box.end);
    const full = (box: Box, length: number) => {
      requireValid(
        box.end - box.data >= length && bytes.readUInt32BE(box.data) === 0,
      );
    };
    const top = boxes(0, bytes.length);
    requireValid(
      top[0]?.type === 'ftyp' &&
        top.every((b) =>
          ['ftyp', 'moov', 'mdat', 'free', 'skip', 'wide'].includes(b.type),
        ),
    );
    const ftyp = one(top, 'ftyp');
    requireValid(
      ftyp.end - ftyp.data >= 8 &&
        ftyp.end - ftyp.data <= 1024 &&
        (ftyp.end - ftyp.data) % 4 === 0,
    );
    const brands = [bytes.toString('latin1', ftyp.data, ftyp.data + 4)];
    for (let p = ftyp.data + 8; p < ftyp.end; p += 4)
      brands.push(bytes.toString('latin1', p, p + 4));
    requireValid(
      brands.some((b) => ['M4A ', 'isom', 'iso2', 'mp41', 'mp42'].includes(b)),
    );
    const mdats = top.filter((b) => b.type === 'mdat' && b.end > b.data);
    requireValid(mdats.length > 0);
    const movie = children(one(top, 'moov'));
    requireValid(!movie.some((b) => b.type === 'mvex'));
    requireValid(
      !movie.some((b) => b.type === 'pssh'),
      'UPLOAD_UNSUPPORTED_AUDIO_CODEC',
    );
    const timeline = (box: Box, minimum: number) => {
      requireValid(box.end - box.data >= 4);
      const version = bytes[box.data];
      requireValid(
        (version === 0 || version === 1) &&
          bytes.readUIntBE(box.data + 1, 3) === 0 &&
          box.end - box.data >= minimum + (version === 1 ? 12 : 0),
      );
      const p = box.data + (version === 0 ? 12 : 20);
      requireValid(
        bytes.readUInt32BE(p) > 0 &&
          (version === 0
            ? BigInt(bytes.readUInt32BE(p + 4))
            : bytes.readBigUInt64BE(p + 4)) > 0n,
      );
    };
    timeline(one(movie, 'mvhd'), 100);
    const tracks = movie.filter((b) => b.type === 'trak');
    requireValid(tracks.length === 1, 'UPLOAD_AUDIO_ONLY_REQUIRED');
    const track = children(tracks[0]),
      tkhd = one(track, 'tkhd');
    requireValid(
      tkhd.end - tkhd.data >= 84 &&
        [0, 1].includes(bytes[tkhd.data]) &&
        tkhd.end - tkhd.data >= (bytes[tkhd.data] === 1 ? 96 : 84),
    );
    requireValid(
      bytes.readUInt32BE(tkhd.data + (bytes[tkhd.data] === 1 ? 20 : 12)) > 0,
    );
    const media = children(one(track, 'mdia'));
    timeline(one(media, 'mdhd'), 24);
    const handler = one(media, 'hdlr');
    full(handler, 12);
    requireValid(
      bytes.toString('latin1', handler.data + 8, handler.data + 12) === 'soun',
      'UPLOAD_AUDIO_ONLY_REQUIRED',
    );
    const minf = children(one(media, 'minf'));
    requireValid(
      !minf.some((b) => b.type === 'vmhd'),
      'UPLOAD_AUDIO_ONLY_REQUIRED',
    );
    // No external data references or fetching user-controlled URLs.
    const dref = one(children(one(minf, 'dinf')), 'dref');
    full(dref, 8);
    requireValid(bytes.readUInt32BE(dref.data + 4) === 1);
    const refs = boxes(dref.data + 8, dref.end);
    requireValid(
      refs.length === 1 &&
        refs[0].type === 'url ' &&
        refs[0].end - refs[0].data === 4 &&
        bytes.readUInt32BE(refs[0].data) === 1,
    );
    const table = children(one(minf, 'stbl'));
    requireValid(
      !table.some((b) => ['senc', 'saiz', 'saio'].includes(b.type)),
      'UPLOAD_UNSUPPORTED_AUDIO_CODEC',
    );
    for (const group of table.filter(
      (b) => b.type === 'sgpd' || b.type === 'sbgp',
    )) {
      requireValid(group.end - group.data >= 8);
      requireValid(
        bytes.toString('latin1', group.data + 4, group.data + 8) !== 'seig',
        'UPLOAD_UNSUPPORTED_AUDIO_CODEC',
      );
    }
    const stsd = one(table, 'stsd');
    full(stsd, 8);
    requireValid(
      bytes.readUInt32BE(stsd.data + 4) === 1,
      'UPLOAD_UNSUPPORTED_AUDIO_CODEC',
    );
    const entries = boxes(stsd.data + 8, stsd.end);
    requireValid(
      entries.length === 1 && entries[0].type === 'mp4a',
      'UPLOAD_UNSUPPORTED_AUDIO_CODEC',
    );
    const entry = entries[0];
    requireValid(entry.end - entry.data >= 28);
    requireValid(bytes.readUInt16BE(entry.data + 6) === 1);
    requireValid(
      bytes.readUInt16BE(entry.data + 8) === 0,
      'UPLOAD_UNSUPPORTED_AUDIO_CODEC',
    );
    requireValid(
      [1, 2].includes(bytes.readUInt16BE(entry.data + 16)),
      'UPLOAD_UNSUPPORTED_AUDIO_CODEC',
    );
    const sampleRate = bytes.readUInt32BE(entry.data + 24) / 65536;
    const configuration = children({
      type: 'mp4a',
      data: entry.data + 28,
      end: entry.end,
    });
    requireValid(
      configuration.every((b) => ['esds', 'btrt', 'pasp'].includes(b.type)),
      'UPLOAD_UNSUPPORTED_AUDIO_CODEC',
    );
    const esds = one(configuration, 'esds');
    full(esds, 4);
    // MPEG-4 descriptor lengths use at most four continuation bytes.
    const descriptor = (p: number, end: number, tag: number) => {
      requireValid(p < end && bytes[p++] === tag);
      let length = 0,
        finished = false;
      for (let i = 0; i < 4; i++) {
        requireValid(p < end);
        const value = bytes[p++];
        length = length * 128 + (value & 127);
        if (!(value & 128)) {
          finished = true;
          break;
        }
      }
      requireValid(finished && length <= end - p);
      return { data: p, end: p + length };
    };
    const es = descriptor(esds.data + 4, esds.end, 3);
    requireValid(
      es.end === esds.end && es.end - es.data >= 3 && bytes[es.data + 2] === 0,
    );
    const decoder = descriptor(es.data + 3, es.end, 4);
    requireValid(decoder.end - decoder.data >= 13);
    requireValid(
      bytes[decoder.data] === 0x40 && bytes[decoder.data + 1] >> 2 === 5,
      'UPLOAD_UNSUPPORTED_AUDIO_CODEC',
    );
    const asc = descriptor(decoder.data + 13, decoder.end, 5);
    requireValid(
      asc.end === decoder.end &&
        asc.end - asc.data >= 2 &&
        asc.end - asc.data <= 8,
    );
    const sl = descriptor(decoder.end, es.end, 6);
    requireValid(
      sl.end === es.end && sl.end - sl.data === 1 && bytes[sl.data] === 2,
    );
    let bit = asc.data * 8;
    const readBits = (n: number) => {
      requireValid(bit + n <= asc.end * 8);
      let value = 0;
      while (n--) {
        value = value * 2 + ((bytes[bit >> 3] >> (7 - (bit & 7))) & 1);
        bit++;
      }
      return value;
    };
    requireValid(readBits(5) === 2, 'UPLOAD_UNSUPPORTED_AUDIO_CODEC');
    const rates = [
      96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000,
      11025, 8000, 7350,
    ];
    const rate = rates[readBits(4)];
    requireValid(
      !!rate && rate === sampleRate && [1, 2].includes(readBits(4)),
      'UPLOAD_UNSUPPORTED_AUDIO_CODEC',
    );
    requireValid(readBits(3) === 0, 'UPLOAD_UNSUPPORTED_AUDIO_CODEC');
    if (asc.end * 8 - bit >= 16) {
      // AAC-LC encoders can explicitly signal absence of the SBR extension.
      requireValid(
        readBits(11) === 0x2b7 && readBits(5) === 5 && readBits(1) === 0,
        'UPLOAD_UNSUPPORTED_AUDIO_CODEC',
      );
    }
    while (bit < asc.end * 8)
      requireValid(readBits(1) === 0, 'UPLOAD_UNSUPPORTED_AUDIO_CODEC');
    // Sample sizes, timing, chunk mapping and actual mdat ranges must agree.
    const stsz = one(table, 'stsz');
    full(stsz, 12);
    const fixed = bytes.readUInt32BE(stsz.data + 4),
      count = bytes.readUInt32BE(stsz.data + 8);
    requireValid(
      count > 0 &&
        count <= MAX_SAMPLES &&
        stsz.end - stsz.data === 12 + (fixed ? 0 : count * 4),
    );
    const size = (i: number) =>
      fixed || bytes.readUInt32BE(stsz.data + 12 + i * 4);
    const stts = one(table, 'stts');
    full(stts, 8);
    const timings = bytes.readUInt32BE(stts.data + 4);
    requireValid(
      timings > 0 &&
        timings <= count &&
        stts.end - stts.data === 8 + timings * 8,
    );
    let timed = 0;
    for (let i = 0; i < timings; i++) {
      const p = stts.data + 8 + i * 8,
        n = bytes.readUInt32BE(p);
      requireValid(n > 0 && bytes.readUInt32BE(p + 4) > 0);
      timed += n;
    }
    requireValid(timed === count);
    const offsets = table.filter((b) => b.type === 'stco' || b.type === 'co64');
    requireValid(offsets.length === 1);
    const offset = offsets[0];
    full(offset, 8);
    const chunks = bytes.readUInt32BE(offset.data + 4),
      width = offset.type === 'co64' ? 8 : 4;
    requireValid(
      chunks > 0 &&
        chunks <= count &&
        offset.end - offset.data === 8 + chunks * width,
    );
    const stsc = one(table, 'stsc');
    full(stsc, 8);
    const mappings = bytes.readUInt32BE(stsc.data + 4);
    requireValid(
      mappings > 0 &&
        mappings <= chunks &&
        stsc.end - stsc.data === 8 + mappings * 12,
    );
    const map = Array.from({ length: mappings }, (_, i) => {
      const p = stsc.data + 8 + i * 12;
      requireValid(bytes.readUInt32BE(p + 8) === 1);
      return {
        first: bytes.readUInt32BE(p),
        samples: bytes.readUInt32BE(p + 4),
      };
    });
    map.forEach((m, i) =>
      requireValid(
        m.first > 0 &&
          m.first <= chunks &&
          m.samples > 0 &&
          m.samples <= count &&
          (i === 0 ? m.first === 1 : m.first > map[i - 1].first),
      ),
    );
    let sample = 0,
      mapping = 0,
      previousEnd = 0,
      mdatIndex = 0;
    for (let chunk = 1; chunk <= chunks; chunk++) {
      if (mapping + 1 < map.length && chunk === map[mapping + 1].first)
        mapping++;
      const n = map[mapping].samples;
      requireValid(n <= count - sample);
      let length = 0;
      for (let i = 0; i < n; i++) {
        const amount = size(sample++);
        requireValid(amount > 0);
        length += amount;
      }
      const p = offset.data + 8 + (chunk - 1) * width;
      const location =
        width === 8 ? bytes.readBigUInt64BE(p) : BigInt(bytes.readUInt32BE(p));
      requireValid(location <= BigInt(bytes.length));
      const start = Number(location);
      while (mdatIndex < mdats.length && start >= mdats[mdatIndex].end)
        mdatIndex++;
      const mdat = mdats[mdatIndex];
      requireValid(
        start >= previousEnd &&
          !!mdat &&
          start >= mdat.data &&
          start + length <= mdat.end,
      );
      previousEnd = start + length;
    }
    requireValid(sample === count);
    return null;
  } catch (error) {
    if (error instanceof InvalidM4a) return error.code;
    // Buffer bounds on untrusted content fail closed; no input bytes enter logs.
    if (error instanceof RangeError) return 'UPLOAD_INVALID_AUDIO_CONTENT';
    throw error;
  }
}
