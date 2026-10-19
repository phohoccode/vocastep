import { config } from 'dotenv';
import { runR2Smoke, SmokeConfigurationError } from '../src/media/r2-smoke';

async function main() {
  // Opt-in must be provided to this process, never implicitly enabled by .env.
  if (process.env.MEDIA_STORAGE_REAL_SMOKE !== 'true')
    throw new SmokeConfigurationError();
  config({ quiet: true });
  const result = await runR2Smoke(process.env);
  console.log(
    `R2 storage operations: ${result.status}; exact-object cleanup: ${result.cleanup}. Browser CORS: NOT RUN.`,
  );
  if (result.status !== 'PASS') process.exitCode = 1;
}
void main().catch((error: unknown) => {
  console.error(
    error instanceof SmokeConfigurationError
      ? error.message
      : 'FAIL — R2 smoke failed; private details suppressed.',
  );
  process.exitCode = 1;
});
