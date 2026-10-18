import {
  ConflictException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Environment } from '../config/environment';
import { AuthRepository, safeIdentity, type Identity } from './auth.repository';
import { PasswordService } from './password.service';
import type { RegisterDto, LoginDto } from './auth.dto';

export const REFRESH_PATTERN = /^[A-Za-z0-9_-]{43}$/;
export const refreshHash = (raw: string): string =>
  createHash('sha256').update(raw).digest('hex');

@Injectable()
export class AuthService {
  constructor(
    private readonly repository: AuthRepository,
    private readonly passwords: PasswordService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  settings() {
    const settings = this.config.get('AUTH', { infer: true });
    if (!settings) throw new ServiceUnavailableException();
    return settings;
  }

  async register(input: RegisterDto): Promise<Identity> {
    this.settings();
    const passwordHash = await this.passwords.hash(input.password);
    try {
      return await this.repository.register(
        input.email.trim().toLowerCase(),
        passwordHash,
        input.displayName,
      );
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      )
        throw new ConflictException();
      throw error;
    }
  }

  async login(input: LoginDto) {
    this.settings();
    const user = await this.repository.credentials(
      input.email.trim().toLowerCase(),
    );
    const verified = await this.passwords.verify(
      user?.passwordHash,
      input.password,
    );
    if (!user || !verified || user.status !== 'ACTIVE')
      throw new UnauthorizedException();
    const identity = safeIdentity(user);
    const refreshToken = randomBytes(32).toString('base64url');
    const accepted = await this.repository.startSession(user.id, {
      tokenHash: refreshHash(refreshToken),
      familyId: randomUUID(),
      expiresAt: this.refreshExpiry(),
    });
    if (!accepted) throw new UnauthorizedException();
    return { ...(await this.access(identity)), refreshToken };
  }

  async refresh(raw: string | undefined) {
    this.settings();
    if (!raw || !REFRESH_PATTERN.test(raw)) throw new UnauthorizedException();
    const refreshToken = randomBytes(32).toString('base64url');
    const identity = await this.repository.rotate(refreshHash(raw), {
      tokenHash: refreshHash(refreshToken),
      expiresAt: this.refreshExpiry(),
    });
    if (!identity) throw new UnauthorizedException();
    return { ...(await this.access(identity)), refreshToken };
  }

  async logout(raw: string | undefined): Promise<void> {
    this.settings();
    if (raw && REFRESH_PATTERN.test(raw))
      await this.repository.logout(refreshHash(raw));
  }

  async authenticate(token: string): Promise<Identity> {
    const settings = this.settings();
    let subject: string;
    try {
      const payload: unknown = await this.jwt.verifyAsync<
        Record<string, unknown>
      >(token, {
        secret: settings.secret,
        algorithms: ['HS256'],
        issuer: settings.issuer,
        audience: settings.audience,
      });
      if (
        !payload ||
        typeof payload !== 'object' ||
        !('sub' in payload) ||
        typeof payload.sub !== 'string' ||
        !/^[A-Za-z0-9_-]{1,30}$/.test(payload.sub) ||
        !('tokenUse' in payload) ||
        payload.tokenUse !== 'access' ||
        !('exp' in payload) ||
        typeof payload.exp !== 'number'
      )
        throw new Error();
      subject = payload.sub;
    } catch {
      throw new UnauthorizedException();
    }
    const identity = await this.repository.identity(subject);
    if (!identity) throw new UnauthorizedException();
    return identity;
  }

  private refreshExpiry(): Date {
    return new Date(Date.now() + this.settings().refreshSeconds * 1000);
  }

  private async access(user: Identity) {
    const settings = this.settings();
    return {
      user,
      tokenType: 'Bearer' as const,
      expiresIn: settings.accessSeconds,
      accessToken: await this.jwt.signAsync(
        { tokenUse: 'access' },
        {
          secret: settings.secret,
          algorithm: 'HS256',
          subject: user.id,
          issuer: settings.issuer,
          audience: settings.audience,
          expiresIn: settings.accessSeconds,
          jwtid: randomUUID(),
        },
      ),
    };
  }
}
