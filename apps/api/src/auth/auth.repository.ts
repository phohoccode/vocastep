import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { Prisma } from '../generated/prisma/client';

export const publicIdentity = {
  id: true,
  email: true,
  displayName: true,
  role: true,
  learnerProfile: { select: { selectedCefrLevel: true } },
} satisfies Prisma.UserSelect;

export type Identity = Prisma.UserGetPayload<{ select: typeof publicIdentity }>;
export type Credentials = Identity & {
  passwordHash: string;
  status: 'ACTIVE' | 'INACTIVE';
};
export function safeIdentity(user: Identity): Identity {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    learnerProfile: user.learnerProfile,
  };
}
export interface SessionInput {
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
}

@Injectable()
export class AuthRepository {
  constructor(private readonly prisma: PrismaService) {}

  register(
    email: string,
    passwordHash: string,
    displayName: string,
  ): Promise<Identity> {
    return this.prisma.client.$transaction(async (tx) =>
      tx.user.create({
        data: {
          email,
          passwordHash,
          displayName,
          role: 'STUDENT',
          status: 'ACTIVE',
          learnerProfile: { create: {} },
        },
        select: publicIdentity,
      }),
    );
  }

  credentials(email: string): Promise<Credentials | null> {
    return this.prisma.client.user.findUnique({
      where: { email },
      select: { ...publicIdentity, passwordHash: true, status: true },
    });
  }

  identity(id: string): Promise<Identity | null> {
    return this.prisma.client.user.findFirst({
      where: { id, status: 'ACTIVE' },
      select: publicIdentity,
    });
  }

  async startSession(userId: string, session: SessionInput): Promise<boolean> {
    return this.prisma.client.$transaction(async (tx) => {
      const user = await tx.user.findFirst({
        where: { id: userId, status: 'ACTIVE' },
        select: { id: true },
      });
      if (!user) return false;
      await tx.refreshTokenSession.create({ data: { userId, ...session } });
      return true;
    });
  }

  async rotate(
    tokenHash: string,
    successor: Omit<SessionInput, 'familyId'>,
  ): Promise<Identity | null> {
    const now = new Date();
    return this.prisma.client.$transaction(async (tx) => {
      const prior = await tx.refreshTokenSession.findUnique({
        where: { tokenHash },
        include: { user: { select: { ...publicIdentity, status: true } } },
      });
      if (!prior) return null;
      const revokeFamily = () =>
        tx.refreshTokenSession.updateMany({
          where: { familyId: prior.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
      if (
        prior.revokedAt ||
        prior.expiresAt <= now ||
        prior.user.status !== 'ACTIVE'
      ) {
        await revokeFamily();
        return null; // Commit revocation before the service raises 401.
      }
      const consumed = await tx.refreshTokenSession.updateMany({
        where: { id: prior.id, revokedAt: null, expiresAt: { gt: now } },
        data: { revokedAt: now },
      });
      if (consumed.count !== 1) {
        await revokeFamily();
        return null;
      }
      await tx.refreshTokenSession.create({
        data: { userId: prior.userId, familyId: prior.familyId, ...successor },
      });
      return safeIdentity(prior.user);
    });
  }

  async logout(tokenHash: string): Promise<void> {
    await this.prisma.client.$transaction(async (tx) => {
      const session = await tx.refreshTokenSession.findUnique({
        where: { tokenHash },
        select: { familyId: true },
      });
      if (session)
        await tx.refreshTokenSession.updateMany({
          where: { familyId: session.familyId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
    });
  }
}
