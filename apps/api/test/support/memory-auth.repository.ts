import { randomBytes } from 'node:crypto';
import {
  safeIdentity,
  type AuthRepository,
  type Identity,
  type SessionInput,
} from '../../src/auth/auth.repository';

type Credentials = Identity & {
  passwordHash: string;
  status: 'ACTIVE' | 'INACTIVE';
};
type Session = SessionInput & { userId: string; revokedAt: Date | null };

/** HTTP-only persistence double. DB suites exercise the real repository separately. */
export class MemoryAuthRepository implements Pick<
  AuthRepository,
  'register' | 'credentials' | 'identity' | 'startSession' | 'rotate' | 'logout'
> {
  readonly users = new Map<string, Credentials>();
  readonly sessions = new Map<string, Session>();

  register(
    email: string,
    passwordHash: string,
    displayName: string,
  ): Promise<Identity> {
    if ([...this.users.values()].some((user) => user.email === email))
      return Promise.reject(
        Object.assign(new Error('Private duplicate detail'), { code: 'P2002' }),
      );
    const user: Credentials = {
      id: randomBytes(12).toString('hex'),
      email,
      displayName,
      role: 'STUDENT',
      status: 'ACTIVE',
      passwordHash,
      learnerProfile: { selectedCefrLevel: null },
    };
    this.users.set(user.id, user);
    return Promise.resolve(safeIdentity(user));
  }

  credentials(email: string): Promise<Credentials | null> {
    return Promise.resolve(
      [...this.users.values()].find((user) => user.email === email) ?? null,
    );
  }

  identity(id: string): Promise<Identity | null> {
    const user = this.users.get(id);
    return Promise.resolve(
      user?.status === 'ACTIVE' ? safeIdentity(user) : null,
    );
  }

  startSession(userId: string, session: SessionInput): Promise<boolean> {
    if (this.users.get(userId)?.status !== 'ACTIVE')
      return Promise.resolve(false);
    this.sessions.set(session.tokenHash, {
      userId,
      revokedAt: null,
      ...session,
    });
    return Promise.resolve(true);
  }

  rotate(
    hash: string,
    successor: Omit<SessionInput, 'familyId'>,
  ): Promise<Identity | null> {
    const session = this.sessions.get(hash);
    const user = session ? this.users.get(session.userId) : undefined;
    if (!session || !user) return Promise.resolve(null);
    if (
      session.revokedAt ||
      session.expiresAt <= new Date() ||
      user.status !== 'ACTIVE'
    ) {
      this.revokeFamily(session.familyId);
      return Promise.resolve(null);
    }
    session.revokedAt = new Date();
    this.sessions.set(successor.tokenHash, {
      ...successor,
      familyId: session.familyId,
      userId: user.id,
      revokedAt: null,
    });
    return Promise.resolve(safeIdentity(user));
  }

  logout(hash: string): Promise<void> {
    const session = this.sessions.get(hash);
    if (session) this.revokeFamily(session.familyId);
    return Promise.resolve();
  }

  private revokeFamily(family: string): void {
    for (const session of this.sessions.values())
      if (session.familyId === family) session.revokedAt ??= new Date();
  }
}
