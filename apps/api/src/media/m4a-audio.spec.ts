import { m4aIssue } from './m4a-audio';
import { audioFixture } from '../../test/support/audio-fixtures';
const valid = () => audioFixture('tone-aac-lc.m4a');
const at = (b: Buffer, type: string) => {
  const i = b.indexOf(Buffer.from(type));
  if (i < 0) throw new Error('Missing fixture box');
  return i;
};
describe('M4A track/codec/container validation', () => {
  it.each(['tone-aac-lc.m4a', 'tone-aac-stereo.m4a'])(
    'accepts real AAC-LC %s with complete sample data',
    (name) => {
      expect(m4aIssue(audioFixture(name))).toBeNull();
    },
  );
  it('rejects real video+audio and unsupported ALAC without trusting the extension', () => {
    expect(m4aIssue(audioFixture('video-and-audio.mp4'))).toBe(
      'UPLOAD_AUDIO_ONLY_REQUIRED',
    );
    expect(m4aIssue(audioFixture('tone-alac.m4a'))).toBe(
      'UPLOAD_UNSUPPORTED_AUDIO_CODEC',
    );
  });
  it('rejects every truncated prefix of a real M4A, including intact ftyp/moov with missing samples', () => {
    const b = valid();
    for (let i = 0; i < b.length; i++)
      expect(m4aIssue(b.subarray(0, i))).not.toBeNull();
  });
  it.each([
    (b: Buffer) => b.writeUInt32BE(4, 0),
    (b: Buffer) => b.writeUInt32BE(0xffffffff, 0),
    (b: Buffer) => b.write('vide', at(b, 'hdlr') + 12, 'latin1'),
    (b: Buffer) => b.write('enca', at(b, 'mp4a'), 'latin1'),
    (b: Buffer) => b.writeUInt32BE(0, at(b, 'mp4a') - 4),
    (b: Buffer) => b.write('senc', at(b, 'sgpd'), 'latin1'),
    (b: Buffer) => b.write('seig', at(b, 'sgpd') + 8, 'latin1'),
    (b: Buffer) => b.writeUInt32BE(0, at(b, 'stsz') + 12),
    (b: Buffer) => b.writeUInt32BE(0xffffffff, at(b, 'stco') + 12),
    (b: Buffer) => b.writeUInt32BE(0xffffffff, at(b, 'stsc') + 16),
    (b: Buffer) => b.writeUInt32BE(0xffffffff, at(b, 'stts') + 12),
    (b: Buffer) => b.writeUInt32BE(0, at(b, 'url ') + 4),
    (b: Buffer) => b.writeUInt16BE(2, at(b, 'mp4a') + 12),
    (b: Buffer) => {
      const i = b.indexOf(Buffer.from([0x12, 0x08, 0x56, 0xe5, 0]));
      if (i < 0) throw new Error('Missing ASC');
      b[i] = 0x2a;
    },
  ])(
    'rejects hostile lengths/tracks/encryption/sample tables/AAC config %#',
    (mutate) => {
      const b = valid();
      mutate(b);
      expect(m4aIssue(b)).not.toBeNull();
    },
  );
  it('rejects descriptor continuation overflow, a forged ftyp-only file, unknown top-level and fragmented boxes', () => {
    const b = valid(),
      p = at(b, 'esds') + 9;
    b.fill(0x80, p, p + 4);
    expect(m4aIssue(b)).not.toBeNull();
    expect(m4aIssue(valid().subarray(0, 28))).not.toBeNull();
    for (const type of ['moof', 'sidx', 'junk']) {
      const extra = Buffer.alloc(8);
      extra.writeUInt32BE(8);
      extra.write(type, 4, 'latin1');
      expect(m4aIssue(Buffer.concat([valid(), extra]))).not.toBeNull();
    }
  });
});
