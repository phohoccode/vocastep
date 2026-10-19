import { ConflictException, NotFoundException } from '@nestjs/common';
import {
  ClassroomService,
  hashJoinCode,
  JOIN_CODE_TTL_MS,
} from './classroom.service';
import type {
  ClassroomRepository,
  ClassroomUnitOfWork,
} from './classroom.repository';

describe('Classroom service security and lifecycle', () => {
  const tx = {
    owned: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    audit: jest.fn(),
    remove: jest.fn(),
    eligibleCode: jest.fn(),
    join: jest.fn(),
  };
  const repository = {
    transaction: jest.fn((run: (tx: ClassroomUnitOfWork) => Promise<unknown>) =>
      run(tx as unknown as ClassroomUnitOfWork),
    ),
  };
  const service = new ClassroomService(
    repository as unknown as ClassroomRepository,
  );
  beforeEach(() => {
    jest.clearAllMocks();
    tx.owned.mockReset().mockResolvedValue({ id: 'class1', status: 'ACTIVE' });
    tx.eligibleCode.mockReset();
  });
  it('returns independent random codes only on rotation and persists only hashes', async () => {
    const a = await service.rotate('teacher1', 'class1');
    const b = await service.rotate('teacher1', 'class1');
    expect(a.code).toMatch(/^[a-f0-9]{32}$/);
    expect(a.code).not.toBe(b.code);
    const [teacher, id, data] = tx.update.mock.calls[0] as [
      string,
      string,
      { joinCodeHash: string; joinCodeRotatedAt: Date },
    ];
    expect([teacher, id]).toEqual(['teacher1', 'class1']);
    expect(data.joinCodeHash).toBe(hashJoinCode(a.code));
    expect(a.expiresAt.getTime() - data.joinCodeRotatedAt.getTime()).toBe(
      JOIN_CODE_TTL_MS,
    );
    expect(JSON.stringify(tx.audit.mock.calls)).not.toContain(a.code);
    expect(JSON.stringify(data)).not.toContain(a.code);
  });
  it('never mutates or generates a code when ownership lookup fails', async () => {
    tx.owned.mockRejectedValueOnce(new NotFoundException());
    await expect(service.rotate('foreign', 'class1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(tx.update).not.toHaveBeenCalled();
    expect(tx.audit).not.toHaveBeenCalled();
  });
  it('archiving revokes code without deleting memberships; unarchive does not restore it', async () => {
    await service.lifecycle('teacher1', 'class1', true);
    expect(tx.update).toHaveBeenCalledWith(
      'teacher1',
      'class1',
      expect.objectContaining({
        status: 'ARCHIVED',
        joinCodeEnabled: false,
        joinCodeHash: null,
      }),
    );
    await service.lifecycle('teacher1', 'class1', false);
    expect(tx.update).toHaveBeenLastCalledWith('teacher1', 'class1', {
      status: 'ACTIVE',
      archivedAt: null,
    });
  });
  it('cannot rotate an archived classroom', async () => {
    tx.owned.mockResolvedValueOnce({ status: 'ARCHIVED' });
    await expect(service.rotate('teacher1', 'class1')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(tx.update).not.toHaveBeenCalled();
  });
  it('invalid/ineligible hash returns same safe not-found and creates no membership', async () => {
    tx.eligibleCode.mockResolvedValueOnce(null);
    const code = 'f'.repeat(32);
    await expect(service.join('student1', code)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(tx.eligibleCode).toHaveBeenCalledWith(
      hashJoinCode(code),
      expect.any(Date),
    );
    expect(tx.join).not.toHaveBeenCalled();
  });
  it('membership identity comes from caller and valid classroom, never from input IDs', async () => {
    tx.eligibleCode.mockResolvedValueOnce({ id: 'class1' });
    tx.join.mockResolvedValueOnce({ id: 'membership1' });
    expect(await service.join('student1', 'a'.repeat(32))).toEqual({
      id: 'membership1',
      classroom: { id: 'class1' },
    });
    expect(tx.join).toHaveBeenCalledWith(
      'student1',
      'class1',
      expect.any(Date),
    );
  });
});
