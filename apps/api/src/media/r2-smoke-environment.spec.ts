jest.mock('node:fs', () => ({ readFileSync: jest.fn() }));
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadR2SmokeEnvironment } from './r2-smoke-environment';
import { smokeSettings } from './r2-smoke';

describe('R2 workspace environment loader (synthetic files only)', () => {
  afterEach(() => jest.resetAllMocks());
  it('loads only the API workspace file and preserves explicit process precedence', () => {
    jest
      .mocked(readFileSync)
      .mockReturnValue(
        Buffer.from(
          'MEDIA_STORAGE_REAL_SMOKE=true\nMEDIA_STORAGE_REGION=auto\nMEDIA_STORAGE_SMOKE_PREFIX=vocastep-smoke/loader/\n',
        ),
      );
    const input = {
      MEDIA_STORAGE_REAL_SMOKE: 'false',
      MEDIA_STORAGE_REGION: '',
    };
    const merged = loadR2SmokeEnvironment(input);
    expect(readFileSync).toHaveBeenCalledWith(resolve(__dirname, '../../.env'));
    expect(merged).toEqual({
      ...input,
      MEDIA_STORAGE_SMOKE_PREFIX: 'vocastep-smoke/loader/',
    });
    expect(input).toEqual({
      MEDIA_STORAGE_REAL_SMOKE: 'false',
      MEDIA_STORAGE_REGION: '',
    });
    expect(() => smokeSettings(merged)).toThrow('BLOCKED');
  });
  it('does not infer enable or a prefix when absent', () => {
    jest
      .mocked(readFileSync)
      .mockReturnValue(Buffer.from('MEDIA_STORAGE_REGION=auto'));
    const merged = loadR2SmokeEnvironment({});
    expect(merged.MEDIA_STORAGE_REAL_SMOKE).toBeUndefined();
    expect(merged.MEDIA_STORAGE_SMOKE_PREFIX).toBeUndefined();
    expect(() => smokeSettings(merged)).toThrow('BLOCKED');
  });
  it('supports process-only operation when the workspace file is absent', () => {
    jest.mocked(readFileSync).mockImplementation(() => {
      throw Object.assign(new Error('private path'), { code: 'ENOENT' });
    });
    expect(loadR2SmokeEnvironment({ MEDIA_STORAGE_REGION: 'auto' })).toEqual({
      MEDIA_STORAGE_REGION: 'auto',
    });
  });
  it('sanitizes file failures and never falls back to another env file', () => {
    jest.mocked(readFileSync).mockImplementation(() => {
      throw Object.assign(new Error('private path'), { code: 'EACCES' });
    });
    expect(() => loadR2SmokeEnvironment({})).toThrow('BLOCKED');
    expect(readFileSync).toHaveBeenCalledTimes(1);
  });
});
