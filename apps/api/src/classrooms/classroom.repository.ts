import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type {
  ClassroomQueryDto,
  CreateClassroomDto,
  UpdateClassroomDto,
} from './classroom.dto';
import type { PaginationDto } from '../content/content.dto';

export const classroomSelect = {
  id: true,
  teacherId: true,
  name: true,
  description: true,
  targetCefrLevel: true,
  status: true,
  archivedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ClassroomSelect;
const teacherSelect = {
  ...classroomSelect,
  joinCodeEnabled: true,
  joinCodeExpiresAt: true,
  joinCodeRotatedAt: true,
  _count: { select: { memberships: { where: { status: 'ACTIVE' } } } },
} satisfies Prisma.ClassroomSelect;
const membershipSelect = {
  id: true,
  classroomId: true,
  studentId: true,
  status: true,
  joinedAt: true,
  removedAt: true,
} satisfies Prisma.ClassroomMembershipSelect;

export class ClassroomUnitOfWork {
  constructor(private readonly tx: Prisma.TransactionClient) {}
  async owned(teacherId: string, id: string) {
    const classroom = await this.tx.classroom.findFirst({
      where: { id, teacherId },
      select: teacherSelect,
    });
    if (!classroom) throw new NotFoundException();
    return classroom;
  }
  create(teacherId: string, data: CreateClassroomDto) {
    return this.tx.classroom.create({
      data: { ...data, teacherId },
      select: teacherSelect,
    });
  }
  update(
    teacherId: string,
    id: string,
    data: UpdateClassroomDto | Prisma.ClassroomUpdateManyMutationInput,
  ) {
    return this.tx.classroom.update({
      where: { id, teacherId },
      data,
      select: teacherSelect,
    });
  }
  async remove(teacherId: string, classroomId: string, id: string, now: Date) {
    // Ownership is part of the mutation predicate, as well as the preceding class lookup.
    const found = await this.tx.classroomMembership.findFirst({
      where: { id, classroomId, classroom: { teacherId } },
      select: membershipSelect,
    });
    if (!found) throw new NotFoundException();
    if (found.status === 'REMOVED') return found;
    return this.tx.classroomMembership.update({
      where: { id, classroomId, classroom: { teacherId } },
      data: { status: 'REMOVED', removedAt: now },
      select: membershipSelect,
    });
  }
  eligibleCode(hash: string, now: Date) {
    return this.tx.classroom.findFirst({
      where: {
        joinCodeHash: hash,
        status: 'ACTIVE',
        joinCodeEnabled: true,
        joinCodeExpiresAt: { gt: now },
        teacher: { role: 'TEACHER', status: 'ACTIVE' },
      },
      select: classroomSelect,
    });
  }
  async join(studentId: string, classroomId: string, now: Date) {
    const existing = await this.tx.classroomMembership.findUnique({
      where: { classroomId_studentId: { classroomId, studentId } },
      select: membershipSelect,
    });
    if (existing?.status === 'ACTIVE') return existing;
    if (existing) throw new ConflictException();
    return this.tx.classroomMembership.create({
      data: { classroomId, studentId, joinedAt: now },
      select: membershipSelect,
    });
  }
  audit(actorId: string, action: string, targetId: string) {
    return this.tx.auditLog.create({
      data: { actorId, action, targetType: 'Classroom', targetId },
    });
  }
}

@Injectable()
export class ClassroomRepository {
  constructor(private readonly prisma: PrismaService) {}
  async transaction<T>(
    run: (uow: ClassroomUnitOfWork) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.prisma.client.$transaction(
          (tx) => run(new ClassroomUnitOfWork(tx)),
          { isolationLevel: 'Serializable', maxWait: 5000, timeout: 10000 },
        );
      } catch (error) {
        if (
          !(error instanceof Prisma.PrismaClientKnownRequestError) ||
          !['P2034', 'P2002'].includes(error.code)
        )
          throw error;
        if (attempt >= 2) throw new ConflictException();
      }
    }
  }
  list(teacherId: string, query: ClassroomQueryDto) {
    const where: Prisma.ClassroomWhereInput = {
      teacherId,
      status: query.status,
    };
    return this.prisma.client.$transaction(
      async (tx) => ({
        total: await tx.classroom.count({ where }),
        rows: await tx.classroom.findMany({
          where,
          select: teacherSelect,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip: (query.page - 1) * query.limit,
          take: query.limit,
        }),
      }),
      { isolationLevel: 'RepeatableRead' },
    );
  }
  roster(teacherId: string, classroomId: string, query: PaginationDto) {
    return this.prisma.client.$transaction(
      async (tx) => {
        const classroom = await tx.classroom.findFirst({
          where: { id: classroomId, teacherId },
          select: { id: true },
        });
        if (!classroom) throw new NotFoundException();
        const where = {
          classroomId,
          classroom: { teacherId },
          status: 'ACTIVE' as const,
        };
        return {
          total: await tx.classroomMembership.count({ where }),
          rows: await tx.classroomMembership.findMany({
            where,
            select: {
              ...membershipSelect,
              student: { select: { id: true, displayName: true } },
            },
            orderBy: [{ joinedAt: 'desc' }, { id: 'desc' }],
            skip: (query.page - 1) * query.limit,
            take: query.limit,
          }),
        };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
  studentList(studentId: string, query: PaginationDto) {
    const where = {
      studentId,
      status: 'ACTIVE' as const,
      classroom: { status: 'ACTIVE' as const },
    };
    return this.prisma.client.$transaction(
      async (tx) => ({
        total: await tx.classroomMembership.count({ where }),
        rows: await tx.classroomMembership.findMany({
          where,
          select: {
            ...membershipSelect,
            classroom: { select: classroomSelect },
          },
          orderBy: [{ joinedAt: 'desc' }, { id: 'desc' }],
          skip: (query.page - 1) * query.limit,
          take: query.limit,
        }),
      }),
      { isolationLevel: 'RepeatableRead' },
    );
  }
  async studentDetail(studentId: string, classroomId: string) {
    const membership = await this.prisma.client.classroomMembership.findFirst({
      where: { studentId, classroomId, status: 'ACTIVE' },
      select: { ...membershipSelect, classroom: { select: classroomSelect } },
    });
    if (!membership) throw new NotFoundException();
    return membership;
  }
}
