import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { AssignmentService } from './assignment.service';
import type {
  AssignmentRepository,
  AssignmentRecord,
  AssignmentUnitOfWork,
} from './assignment.repository';
import type { LearningService } from '../learning/learning.service';
import type { PublicationService } from '../admin/publication.service';

describe('Assignment orchestration/validation (repository double)', () => {
  const tx = {
    owned: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    targetsValid: jest.fn(),
    targets: jest.fn(),
    topic: jest.fn(),
    audit: jest.fn(),
    accessible: jest.fn(),
    runs: jest.fn(),
    learning: {},
  };
  const repository = {
    transaction: (run: (unit: AssignmentUnitOfWork) => unknown) =>
      run(tx as unknown as AssignmentUnitOfWork),
  };
  const learning = { sessionInStore: jest.fn(), createInStore: jest.fn() };
  const publication = { topicIssues: jest.fn() };
  const service = new AssignmentService(
    repository as AssignmentRepository,
    learning as unknown as LearningService,
    publication as unknown as PublicationService,
  );
  const current = {
    id: 'assignment1',
    teacherId: 'teacher1',
    topicId: 'topic1',
    title: 'Task',
    targetCefrLevel: 'A1',
    dueAt: null,
    maxRuns: 2,
    passPercent: null,
    status: 'DRAFT',
    topic: { slug: 'topic-one' },
    classroomTargets: [{ classroomId: 'class1' }],
    studentTargets: [],
  } as unknown as AssignmentRecord;
  beforeEach(() => {
    jest.clearAllMocks();
    tx.owned.mockReset().mockResolvedValue(current);
    tx.accessible.mockReset().mockResolvedValue(current);
    tx.targetsValid.mockResolvedValue(true);
    tx.create.mockResolvedValue({ id: 'assignment1' });
    tx.topic.mockResolvedValue({
      cefrLevel: 'A1',
      status: 'PUBLISHED',
      publishedAt: new Date('2000-01-01Z'),
    });
    publication.topicIssues.mockReturnValue([]);
    tx.runs.mockResolvedValue([]);
  });
  it('creates draft and targets/audit under authenticated owner', async () => {
    await service.create('teacher1', {
      title: 'Task',
      topicId: 'topic1',
      targetCefrLevel: 'A1',
      classroomIds: ['class1'],
    });
    expect(tx.create).toHaveBeenCalledWith(
      expect.objectContaining({ teacherId: 'teacher1', dueAt: null }),
    );
    expect(tx.targets).toHaveBeenCalledWith(
      'teacher1',
      'assignment1',
      ['class1'],
      [],
    );
    expect(tx.audit).toHaveBeenCalledWith(
      'teacher1',
      'assignment.create',
      'assignment1',
    );
  });
  it('validates all targets before publication or mutation', async () => {
    tx.targetsValid.mockResolvedValueOnce(false);
    await expect(
      service.publish('teacher1', 'assignment1'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(tx.update).not.toHaveBeenCalled();
    expect(tx.audit).not.toHaveBeenCalled();
  });
  it.each(['DRAFT', 'ARCHIVED'])(
    'rejects nonpublished topic %s',
    async (status) => {
      tx.topic.mockResolvedValueOnce({ cefrLevel: 'A1', status });
      await expect(
        service.publish('teacher1', 'assignment1'),
      ).rejects.toBeInstanceOf(BadRequestException);
    },
  );
  it('cannot bypass existing media quality gate or mismatch target level', async () => {
    publication.topicIssues.mockReturnValueOnce([{ field: 'media' }]);
    await expect(
      service.publish('teacher1', 'assignment1'),
    ).rejects.toBeInstanceOf(BadRequestException);
    tx.topic.mockResolvedValueOnce({ cefrLevel: 'B1' });
    await expect(
      service.publish('teacher1', 'assignment1'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
  it('cannot publish missing recipients or past due date', async () => {
    tx.owned.mockResolvedValueOnce({ ...current, classroomTargets: [] });
    await expect(
      service.publish('teacher1', 'assignment1'),
    ).rejects.toBeInstanceOf(BadRequestException);
    tx.owned.mockResolvedValueOnce({
      ...current,
      dueAt: new Date('2000-01-01Z'),
    });
    await expect(
      service.publish('teacher1', 'assignment1'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
  it('freezes published settings, including target mutation', async () => {
    tx.owned.mockResolvedValueOnce({ ...current, status: 'PUBLISHED' });
    await expect(
      service.update('teacher1', 'assignment1', { studentIds: [] }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.targets).not.toHaveBeenCalled();
  });
  it('uses existing LearningService in same transaction, resumes and requires explicit retry', async () => {
    await service.start('student1', 'assignment1');
    expect(learning.createInStore).toHaveBeenCalledWith(
      'student1',
      { topicSlug: 'topic-one', targetLevel: 'A1' },
      tx.learning,
      'assignment1',
    );
    tx.runs.mockResolvedValueOnce([{ id: 'active1', status: 'ACTIVE' }]);
    await service.start('student1', 'assignment1', true);
    expect(learning.sessionInStore).toHaveBeenLastCalledWith(
      'student1',
      'active1',
      tx.learning,
    );
    tx.runs.mockResolvedValueOnce([{ id: 'complete1', status: 'COMPLETED' }]);
    await service.start('student1', 'assignment1');
    expect(learning.sessionInStore).toHaveBeenLastCalledWith(
      'student1',
      'complete1',
      tx.learning,
    );
    tx.runs.mockResolvedValueOnce([
      { status: 'ABANDONED' },
      { status: 'COMPLETED' },
    ]);
    await expect(
      service.start('student1', 'assignment1', true),
    ).rejects.toBeInstanceOf(ConflictException);
  });
  it('archive retains targets/history and is idempotent', async () => {
    await service.archive('teacher1', 'assignment1');
    expect(tx.update).toHaveBeenCalledWith(
      'teacher1',
      'assignment1',
      expect.objectContaining({ status: 'ARCHIVED' }),
    );
    tx.owned.mockResolvedValueOnce({ ...current, status: 'ARCHIVED' });
    tx.update.mockClear();
    tx.audit.mockClear();
    await service.archive('teacher1', 'assignment1');
    expect(tx.update).not.toHaveBeenCalled();
    expect(tx.audit).not.toHaveBeenCalled();
  });
});
