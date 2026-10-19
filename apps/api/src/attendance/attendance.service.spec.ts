import { ConflictException } from '@nestjs/common';
import { AttendanceService } from './attendance.service';
import type {
  AttendanceRepository,
  AttendanceUnitOfWork,
} from './attendance.repository';

describe('Attendance lifecycle orchestration (repository double)', () => {
  const unit = {
    classrooms: { owned: jest.fn() },
    existing: jest.fn(),
    create: jest.fn(),
    owned: jest.fn(),
    mark: jest.fn(),
    close: jest.fn(),
    audit: jest.fn(),
  };
  const repository = {
    transaction: (run: (u: AttendanceUnitOfWork) => unknown) =>
      run(unit as unknown as AttendanceUnitOfWork),
  };
  const service = new AttendanceService(repository as AttendanceRepository);
  const input = { title: 'Meeting', startsAt: '2026-10-19T08:00:00.123Z' };
  beforeEach(() => {
    jest.resetAllMocks();
    unit.classrooms.owned.mockResolvedValue({ status: 'ACTIVE' });
    unit.existing.mockResolvedValue(null);
    unit.create.mockResolvedValue({ id: 'meeting1' });
    unit.owned.mockResolvedValue({
      id: 'meeting1',
      classroomId: 'class1',
      status: 'OPEN',
    });
    unit.close.mockResolvedValue({ id: 'meeting1', status: 'CLOSED' });
  });
  it('creates explicitly without premarking anyone, and audits the trusted actor', async () => {
    await service.create('teacher1', 'class1', input);
    expect(unit.create).toHaveBeenCalledWith(
      'teacher1',
      'class1',
      'Meeting',
      new Date(input.startsAt),
    );
    expect(unit.mark).not.toHaveBeenCalled();
    expect(unit.audit).toHaveBeenCalledWith(
      'teacher1',
      'attendance.create',
      'meeting1',
    );
  });
  it('same meeting creation resumes while conflicting title is rejected', async () => {
    unit.existing.mockResolvedValue({ id: 'meeting1', title: input.title });
    expect(await service.create('teacher1', 'class1', input)).toEqual({
      id: 'meeting1',
      title: input.title,
    });
    expect(unit.create).not.toHaveBeenCalled();
    expect(unit.audit).not.toHaveBeenCalled();
    await expect(
      service.create('teacher1', 'class1', { ...input, title: 'Different' }),
    ).rejects.toThrow(ConflictException);
  });
  it('cannot create in an archived class', async () => {
    unit.classrooms.owned.mockResolvedValue({ status: 'ARCHIVED' });
    await expect(service.create('teacher1', 'class1', input)).rejects.toThrow(
      ConflictException,
    );
    expect(unit.create).not.toHaveBeenCalled();
  });
  it('close does not mark unmarked students, and repeated close does not create audits', async () => {
    await service.close('teacher1', 'meeting1');
    expect(unit.mark).not.toHaveBeenCalled();
    expect(unit.audit).toHaveBeenCalledWith(
      'teacher1',
      'attendance.close',
      'meeting1',
    );
    unit.owned.mockResolvedValue({ id: 'meeting1', status: 'CLOSED' });
    unit.audit.mockClear();
    unit.close.mockClear();
    await service.close('teacher1', 'meeting1');
    expect(unit.close).not.toHaveBeenCalled();
    expect(unit.audit).not.toHaveBeenCalled();
  });
  it.each(['closed', 'archived'])(
    'blocks marking for %s lifecycle',
    async (mode) => {
      if (mode === 'closed')
        unit.owned.mockResolvedValue({
          id: 'meeting1',
          classroomId: 'class1',
          status: 'CLOSED',
        });
      else unit.classrooms.owned.mockResolvedValue({ status: 'ARCHIVED' });
      await expect(
        service.mark('teacher1', 'meeting1', 'student1', { status: 'PRESENT' }),
      ).rejects.toThrow(ConflictException);
      expect(unit.mark).not.toHaveBeenCalled();
      expect(unit.audit).not.toHaveBeenCalled();
    },
  );
  it('does not audit unsuccessful membership validation', async () => {
    unit.mark.mockRejectedValue(new Error('membership validation failed'));
    await expect(
      service.mark('teacher1', 'meeting1', 'outsider', { status: 'LATE' }),
    ).rejects.toThrow();
    expect(unit.audit).not.toHaveBeenCalled();
  });
});
