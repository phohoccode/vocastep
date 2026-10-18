import { Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';
import { randomBytes } from 'node:crypto';

@Injectable()
export class PasswordService {
  private dummy?: Promise<string>;

  hash(password: string): Promise<string> {
    return hash(password, {
      // Library declares an ambient const enum incompatible with isolatedModules.
      // Its documented numeric value 2 selects Argon2id explicitly.
      algorithm: 2,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
      outputLen: 32,
    });
  }

  async verify(
    encoded: string | undefined,
    password: string,
  ): Promise<boolean> {
    // Unknown accounts still perform the same expensive verification operation.
    const candidate =
      encoded ??
      (await (this.dummy ??= this.hash(randomBytes(32).toString('hex'))));
    try {
      return await verify(candidate, password);
    } catch {
      return false;
    }
  }
}
