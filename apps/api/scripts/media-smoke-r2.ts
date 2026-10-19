import { runR2Smoke, SmokeConfigurationError } from '../src/media/r2-smoke';
import { loadR2SmokeEnvironment } from '../src/media/r2-smoke-environment';

async function main() {
  // Both explicit opt-in and test-prefix validation remain in runR2Smoke.
  const result = await runR2Smoke(loadR2SmokeEnvironment());
  console.log(
    `R2 storage operations: ${result.status}; exact-object cleanup: ${result.cleanup}. Browser CORS: NOT RUN.`,
  );
  for (const diagnostic of result.diagnostics ?? [])
    console.error(`R2 diagnostic: ${JSON.stringify(diagnostic)}`);
  console.log(
    `R2 completed operations: ${(result.operations ?? []).join(', ') || 'NONE'}`,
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
