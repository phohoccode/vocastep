import { ConflictException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import type { PrismaService } from '../prisma/prisma.service';
import { ClassroomRepository } from './classroom.repository';

describe('Classroom transaction retries', () => {
  const transaction = jest.fn();
  const repository = new ClassroomRepository({
    client: { $transaction: transaction },
  } as unknown as PrismaService);
  const failure = (code: string) =>
    new Prisma.PrismaClientKnownRequestError('private driver detail', {
      code,
      clientVersion: '7.10.1',
    });
  beforeEach(() => transaction.mockReset());
  it.each(['P2002', 'P2034'])(
    'retries %s inside Serializable transaction without unbounded loops',
    async (code) => {
      transaction
        .mockRejectedValueOnce(failure(code))
        .mockResolvedValueOnce('committed');
      await expect(
        repository.transaction(async () => Promise.resolve('value')),
      ).resolves.toBe('committed');
      expect(transaction).toHaveBeenCalledTimes(2);
      expect(transaction).toHaveBeenCalledWith(expect.any(Function), {
        isolationLevel: 'Serializable',
        maxWait: 5000,
        timeout: 10000,
      });
    },
  );
  it('returns safe conflict after three attempts', async () => {
    transaction.mockRejectedValue(failure('P2034'));
    await expect(
      repository.transaction(async () => Promise.resolve(null)),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(transaction).toHaveBeenCalledTimes(3);
  });
  it('does not retry foreign-key or arbitrary failures', async () => {
    transaction.mockRejectedValue(failure('P2003'));
    await expect(
      repository.transaction(async () => Promise.resolve(null)),
    ).rejects.toMatchObject({ code: 'P2003' });
    expect(transaction).toHaveBeenCalledTimes(1);
  });
});
