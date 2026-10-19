import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { LearningUnitOfWork } from '../learning/learning.repository';
import { editorialTopicInclude } from '../admin/publication.service';
import {
  requireAssignmentAccess,
  studentAssignmentWhere,
} from './assignment.policy';
import type { PaginationDto } from '../content/content.dto';
import type { AssignmentQueryDto } from './assignment.dto';

export const assignmentInclude = {
  topic: { select: { id: true, slug: true, title: true, cefrLevel: true } },
  classroomTargets: {
    select: {
      classroomId: true,
      classroom: { select: { id: true, name: true, status: true } },
    },
  },
  studentTargets: {
    select: {
      studentId: true,
      student: { select: { id: true, displayName: true } },
    },
  },
} satisfies Prisma.AssignmentInclude;
const learnerInclude = {
  topic: assignmentInclude.topic,
} satisfies Prisma.AssignmentInclude;
export const runSelect = {
  id: true,
  status: true,
  completedActivities: true,
  totalScore: true,
  startedAt: true,
  completedAt: true,
  attempts: {
    orderBy: { attemptNumber: 'asc' },
    select: {
      activityType: true,
      attemptNumber: true,
      status: true,
      score: true,
      maxScore: true,
    },
  },
} satisfies Prisma.LearningSessionSelect;
export type AssignmentRecord = Prisma.AssignmentGetPayload<{
  include: typeof assignmentInclude;
}>;
export type LearnerAssignmentRecord = Prisma.AssignmentGetPayload<{
  include: typeof learnerInclude;
}>;
export type AssignmentRun = Prisma.LearningSessionGetPayload<{
  select: typeof runSelect;
}>;
export class AssignmentUnitOfWork {
  readonly learning: LearningUnitOfWork;
  constructor(private readonly tx: Prisma.TransactionClient) {
    this.learning = new LearningUnitOfWork(tx);
  }
  async owned(teacherId: string, id: string) {
    const assignment = await this.tx.assignment.findFirst({
      where: { id, teacherId },
      include: assignmentInclude,
    });
    if (!assignment) throw new NotFoundException();
    return assignment;
  }
  topic(id: string) {
    return this.tx.topic.findUnique({
      where: { id },
      include: editorialTopicInclude,
    });
  }
  async targetsValid(
    teacherId: string,
    classroomIds: string[],
    studentIds: string[],
  ) {
    const [classes, students] = await Promise.all([
      this.tx.classroom.count({
        where: { id: { in: classroomIds }, teacherId, status: 'ACTIVE' },
      }),
      this.tx.user.count({
        where: {
          id: { in: studentIds },
          role: 'STUDENT',
          status: 'ACTIVE',
          classroomMemberships: {
            some: {
              status: 'ACTIVE',
              classroom: { teacherId, status: 'ACTIVE' },
            },
          },
        },
      }),
    ]);
    return classes === classroomIds.length && students === studentIds.length;
  }
  create(data: Prisma.AssignmentUncheckedCreateInput) {
    return this.tx.assignment.create({ data, select: { id: true } });
  }
  update(
    teacherId: string,
    id: string,
    data: Prisma.AssignmentUpdateManyMutationInput,
  ) {
    return this.tx.assignment.update({
      where: { id, teacherId },
      data,
      select: { id: true },
    });
  }
  async targets(
    teacherId: string,
    id: string,
    classroomIds: string[],
    studentIds: string[],
  ) {
    await this.owned(teacherId, id);
    await this.tx.assignmentClassroomTarget.deleteMany({
      where: { assignmentId: id, assignment: { teacherId } },
    });
    await this.tx.assignmentStudentTarget.deleteMany({
      where: { assignmentId: id, assignment: { teacherId } },
    });
    if (classroomIds.length)
      await this.tx.assignmentClassroomTarget.createMany({
        data: classroomIds.map((classroomId) => ({
          assignmentId: id,
          classroomId,
        })),
      });
    if (studentIds.length)
      await this.tx.assignmentStudentTarget.createMany({
        data: studentIds.map((studentId) => ({ assignmentId: id, studentId })),
      });
  }
  audit(actorId: string, action: string, id: string) {
    return this.tx.auditLog.create({
      data: { actorId, action, targetType: 'Assignment', targetId: id },
    });
  }
  async accessible(studentId: string, id: string, write = false) {
    await requireAssignmentAccess(this.tx, studentId, id, write);
    const assignment = await this.tx.assignment.findFirst({
      where: { id, ...studentAssignmentWhere(studentId) },
      include: learnerInclude,
    });
    if (!assignment) throw new NotFoundException();
    return assignment;
  }
  runs(studentId: string, assignmentId: string) {
    return this.tx.learningSession.findMany({
      where: { assignmentId, userId: studentId },
      select: runSelect,
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
    });
  }
  async teacherList(teacherId: string, q: AssignmentQueryDto) {
    const where: Prisma.AssignmentWhereInput = {
      teacherId,
      status: q.status,
      topicId: q.topicId,
      ...(q.classroomId
        ? {
            classroomTargets: {
              some: { classroomId: q.classroomId, classroom: { teacherId } },
            },
          }
        : {}),
      ...(q.search
        ? { title: { contains: q.search.replace(/[\\%_]/g, '\\$&') } }
        : {}),
    };
    return {
      total: await this.tx.assignment.count({ where }),
      rows: await this.tx.assignment.findMany({
        where,
        include: assignmentInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (q.page - 1) * q.limit,
        take: q.limit,
      }),
    };
  }
  async learnerList(studentId: string, q: PaginationDto) {
    const where = studentAssignmentWhere(studentId);
    return {
      total: await this.tx.assignment.count({ where }),
      rows: await this.tx.assignment.findMany({
        where,
        include: {
          ...learnerInclude,
          sessions: {
            where: { userId: studentId },
            select: runSelect,
            orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
          },
        },
        orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
        skip: (q.page - 1) * q.limit,
        take: q.limit,
      }),
    };
  }
  async results(teacherId: string, id: string, q: PaginationDto) {
    const assignment = await this.owned(teacherId, id);
    const where: Prisma.UserWhereInput = {
      role: 'STUDENT',
      status: 'ACTIVE',
      OR: [
        {
          assignmentTargets: {
            some: { assignmentId: id, assignment: { teacherId } },
          },
        },
        {
          classroomMemberships: {
            some: {
              status: 'ACTIVE',
              classroom: {
                teacherId,
                status: 'ACTIVE',
                assignmentTargets: { some: { assignmentId: id } },
              },
            },
          },
        },
      ],
    };
    const total = await this.tx.user.count({ where });
    const rows = await this.tx.user.findMany({
      where,
      select: {
        id: true,
        displayName: true,
        learningSessions: {
          where: { assignmentId: id, assignment: { teacherId } },
          select: runSelect,
          orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
        },
      },
      orderBy: { id: 'asc' },
      skip: (q.page - 1) * q.limit,
      take: q.limit,
    });
    return { assignment, total, rows };
  }
}
@Injectable()
export class AssignmentRepository {
  constructor(private readonly prisma: PrismaService) {}
  async transaction<T>(
    run: (unit: AssignmentUnitOfWork) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.prisma.client.$transaction(
          (tx) => run(new AssignmentUnitOfWork(tx)),
          { isolationLevel: 'Serializable', maxWait: 5000, timeout: 10000 },
        );
      } catch (error) {
        if (
          !(error instanceof Prisma.PrismaClientKnownRequestError) ||
          !['P2002', 'P2034'].includes(error.code)
        )
          throw error;
        if (attempt >= 2) throw new ConflictException();
      }
    }
  }
}
