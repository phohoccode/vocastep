import { randomBytes } from 'node:crypto';
import { PasswordService } from './password.service';

describe('Argon2id passwords', () => {
  it('uses salted Argon2id and verifies correct/incorrect/unknown/invalid hashes', async () => {
    const service = new PasswordService();
    const password = randomBytes(32).toString('hex');
    const first = await service.hash(password);
    const second = await service.hash(password);
    expect(first).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(first).not.toBe(second);
    expect(first).not.toContain(password);
    await expect(service.verify(first, password)).resolves.toBe(true);
    await expect(service.verify(first, 'incorrect')).resolves.toBe(false);
    await expect(service.verify(undefined, password)).resolves.toBe(false);
    await expect(service.verify('not-a-hash', password)).resolves.toBe(false);
  });
});
