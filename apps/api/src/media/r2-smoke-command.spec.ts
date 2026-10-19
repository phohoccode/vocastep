// Offline command test: synthetic environment and mocked storage only.
jest.mock('./r2-smoke-environment', () => ({
  loadR2SmokeEnvironment: jest.fn(),
}));
jest.mock('./r2-smoke', () => ({
  ...jest.requireActual<typeof import('./r2-smoke')>('./r2-smoke'),
  runR2Smoke: jest.fn(),
}));

import { runR2Smoke } from './r2-smoke';
import { loadR2SmokeEnvironment } from './r2-smoke-environment';

describe('R2 command workspace configuration (offline)', () => {
  it('passes merged configuration without logging it', async () => {
    const previousExit = process.exitCode;
    const log = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    const config = { MEDIA_STORAGE_REAL_SMOKE: 'true' };
    jest.mocked(loadR2SmokeEnvironment).mockReturnValue(config);
    const smoke = jest.mocked(runR2Smoke).mockResolvedValue({
      status: 'PASS',
      cleanup: 'PASS',
    });
    try {
      jest.requireActual<object>('../../scripts/media-smoke-r2');
      await Promise.resolve();
      expect(smoke).toHaveBeenCalledTimes(1);
      expect(smoke.mock.calls[0][0]).toBe(config);
      expect(log).toHaveBeenCalledWith(
        'R2 storage operations: PASS; exact-object cleanup: PASS. Browser CORS: NOT RUN.',
      );
    } finally {
      process.exitCode = previousExit;
      log.mockRestore();
    }
  });
});
