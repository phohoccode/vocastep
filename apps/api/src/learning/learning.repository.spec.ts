import { ConfigService } from '@nestjs/config';
import { ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { LearningRepository } from './learning.repository';

describe('learning transaction conflict policy (offline)', () => {
  const setup = () => {
    const prisma = new PrismaService(new ConfigService());
    const transaction = jest.fn<Promise<string>, unknown[]>();
    Object.defineProperty(prisma, 'client', {
      value: { $transaction: transaction },
    });
    return { repository: new LearningRepository(prisma), transaction };
  };
  it.each(['P2034', 'P2002'])(
    'retries %s within Serializable bounds',
    async (code) => {
      const { repository, transaction } = setup();
      transaction
        .mockRejectedValueOnce({ code })
        .mockResolvedValueOnce('saved');
      await expect(
        repository.transaction(() => Promise.resolve('unused')),
      ).resolves.toBe('saved');
      expect(transaction).toHaveBeenCalledTimes(2);
      expect(transaction.mock.calls[0][1]).toEqual({
        isolationLevel: 'Serializable',
        maxWait: 5000,
        timeout: 10000,
      });
    },
  );
  it('bounds retries and returns a deterministic409', async () => {
    const { repository, transaction } = setup();
    transaction.mockRejectedValue({ code: 'P2034' });
    await expect(
      repository.transaction(() => Promise.resolve('unused')),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(transaction).toHaveBeenCalledTimes(3);
  });
  it('does not retry arbitrary failures', async () => {
    const { repository, transaction } = setup();
    const failure = new Error('synthetic');
    transaction.mockRejectedValue(failure);
    await expect(
      repository.transaction(() => Promise.resolve('unused')),
    ).rejects.toBe(failure);
    expect(transaction).toHaveBeenCalledTimes(1);
  });
});
