import { expect, type Page } from '@playwright/test';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

// Opt-in baseline capture/byte comparison, using the existing browser fixtures.
// Artifacts stay in ignored tmp/; production markup and styles are untouched.
const mode = process.env.BULK_IMPORT_FREEZE_MODE;
const directory = path.resolve(__dirname, '../../../tmp/04k-ui-freeze');

export async function prepareImportFreeze(page: Page) {
  if (!mode) return;
  await page.addInitScript(() => {
    let counter = 0;
    Object.defineProperty(crypto, 'randomUUID', {
      value: () =>
        `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`,
    });
  });
}

export async function captureImportFreeze(page: Page, name: string) {
  if (!mode) return;
  await page.evaluate(() => document.fonts.ready);
  const state = await page.evaluate(() => ({
    main: document.querySelector('main')?.outerHTML,
    dialog: document.querySelector('[role="dialog"]')?.outerHTML ?? null,
    values: Array.from(document.querySelectorAll('input,textarea,select')).map(
      (element) => {
        const input = element as HTMLInputElement;
        return {
          id: input.id,
          value: input.type === 'file' ? '[file]' : input.value,
          checked: input.checked,
        };
      },
    ),
    focus: document.activeElement?.getAttribute('id'),
  }));
  const dom = JSON.stringify(state, null, 2);
  const png = await page.screenshot({
    fullPage: true,
    animations: 'disabled',
    caret: 'hide',
  });
  const target = path.join(
    directory,
    mode === 'baseline' ? 'baseline' : 'after',
  );
  await mkdir(target, { recursive: true });
  await writeFile(path.join(target, `${name}.json`), dom);
  await writeFile(path.join(target, `${name}.png`), png);
  if (mode !== 'baseline') {
    expect(dom, `DOM/form/focus freeze: ${name}`).toBe(
      await readFile(path.join(directory, 'baseline', `${name}.json`), 'utf8'),
    );
    expect(
      png.equals(
        await readFile(path.join(directory, 'baseline', `${name}.png`)),
      ),
      `Screenshot byte freeze: ${name}`,
    ).toBe(true);
  }
}
