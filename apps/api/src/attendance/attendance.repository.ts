import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ClassroomUnitOfWork } from '../classrooms/classroom.repository';
import type { PaginationDto } from '../content/content.dto';
import type { AttendanceQueryDto, MarkAttendanceDto } from './attendance.dto';

export const attendanceSelect = {
  id: true,
  classroomId: true,
  createdById: true,
  title: true,
  startsAt: true,
  status: true,
  closedAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.AttendanceSessionSelect;
export const recordSelect = {
  sessionId: true,
  studentId: true,
  status: true,
  note: true,
  markedById: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.AttendanceRecordSelect;
export type AttendanceSessionRow = Prisma.AttendanceSessionGetPayload<{
  select: typeof attendanceSelect;
}>;
const eligible = {
  status: 'ACTIVE',
  student: { role: 'STUDENT', status: 'ACTIVE' },
} satisfies Prisma.ClassroomMembershipWhereInput;
export class AttendanceUnitOfWork {
  readonly classrooms: ClassroomUnitOfWork;
  constructor(private readonly tx: Prisma.TransactionClient) {
    this.classrooms = new ClassroomUnitOfWork(tx);
  }
  async owned(teacherId: string, id: string) {
    const session = await this.tx.attendanceSession.findFirst({
      where: { id, classroom: { teacherId } },
      select: attendanceSelect,
    });
    if (!session) throw new NotFoundException();
    return session;
  }
  existing(classroomId: string, startsAt: Date) {
    return this.tx.attendanceSession.findUnique({
      where: { classroomId_startsAt: { classroomId, startsAt } },
      select: attendanceSelect,
    });
  }
  create(
    teacherId: string,
    classroomId: string,
    title: string,
    startsAt: Date,
  ) {
    return this.tx.attendanceSession.create({
      data: { classroomId, createdById: teacherId, title, startsAt },
      select: attendanceSelect,
    });
  }
  close(teacherId: string, id: string) {
    return this.tx.attendanceSession.update({
      where: { id, classroom: { teacherId } },
      data: { status: 'CLOSED', closedAt: new Date() },
      select: attendanceSelect,
    });
  }
  async mark(
    teacherId: string,
    session: AttendanceSessionRow,
    studentId: string,
    input: MarkAttendanceDto,
  ) {
    const member = await this.tx.classroomMembership.findFirst({
      where: {
        classroomId: session.classroomId,
        classroom: { teacherId },
        studentId,
        ...eligible,
      },
      select: { id: true },
    });
    if (!member) throw new NotFoundException();
    return this.tx.attendanceRecord.upsert({
      where: { sessionId_studentId: { sessionId: session.id, studentId } },
      create: {
        sessionId: session.id,
        studentId,
        ...input,
        markedById: teacherId,
      },
      update: { ...input, markedById: teacherId },
      select: recordSelect,
    });
  }
  async list(teacherId: string, q: AttendanceQueryDto, classroomId?: string) {
    if (classroomId) await this.classrooms.owned(teacherId, classroomId);
    const where: Prisma.AttendanceSessionWhereInput = {
      classroomId,
      classroom: { teacherId },
      status: q.status,
    };
    return {
      total: await this.tx.attendanceSession.count({ where }),
      rows: await this.tx.attendanceSession.findMany({
        where,
        select: {
          ...attendanceSelect,
          classroom: { select: { id: true, name: true } },
        },
        orderBy: [{ startsAt: 'desc' }, { id: 'desc' }],
        skip: (q.page - 1) * q.limit,
        take: q.limit,
      }),
    };
  }
  async roster(
    teacherId: string,
    session: AttendanceSessionRow,
    q: PaginationDto,
  ) {
    const where: Prisma.ClassroomMembershipWhereInput = {
      classroomId: session.classroomId,
      classroom: { teacherId },
      ...eligible,
    };
    const total = await this.tx.classroomMembership.count({ where });
    const members = await this.tx.classroomMembership.findMany({
      where,
      select: {
        student: {
          select: {
            id: true,
            displayName: true,
            attendanceRecords: {
              where: { sessionId: session.id },
              select: recordSelect,
            },
          },
        },
      },
      orderBy: [{ joinedAt: 'asc' }, { id: 'asc' }],
      skip: (q.page - 1) * q.limit,
      take: q.limit,
    });
    const counts = await this.tx.attendanceRecord.groupBy({
      by: ['status'],
      where: {
        sessionId: session.id,
        session: { classroom: { teacherId } },
        student: { classroomMemberships: { some: where } },
      },
      _count: { _all: true },
    });
    const summary = {
      total,
      unmarked: total,
      present: 0,
      absent: 0,
      late: 0,
      excused: 0,
    };
    const keys = {
      PRESENT: 'present',
      ABSENT: 'absent',
      LATE: 'late',
      EXCUSED: 'excused',
    } as const;
    for (const c of counts) {
      summary[keys[c.status]] = c._count._all;
      summary.unmarked -= c._count._all;
    }
    return {
      total,
      summary,
      rows: members.map(({ student }) => ({
        student: { id: student.id, displayName: student.displayName },
        record: student.attendanceRecords[0] ?? null,
      })),
    };
  }
  async history(studentId: string, q: PaginationDto) {
    const where = { studentId };
    return {
      total: await this.tx.attendanceRecord.count({ where }),
      rows: await this.tx.attendanceRecord.findMany({
        where,
        select: {
          status: true,
          note: true,
          createdAt: true,
          updatedAt: true,
          session: {
            select: {
              id: true,
              title: true,
              startsAt: true,
              status: true,
              closedAt: true,
              classroom: { select: { id: true, name: true } },
            },
          },
        },
        orderBy: [{ session: { startsAt: 'desc' } }, { sessionId: 'desc' }],
        skip: (q.page - 1) * q.limit,
        take: q.limit,
      }),
    };
  }
  audit(actorId: string, action: string, targetId: string) {
    return this.tx.auditLog.create({
      data: { actorId, action, targetType: 'AttendanceSession', targetId },
    });
  }
}
@Injectable()
export class AttendanceRepository {
  constructor(private readonly prisma: PrismaService) {}
  async transaction<T>(
    run: (unit: AttendanceUnitOfWork) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.prisma.client.$transaction(
          (tx) => run(new AttendanceUnitOfWork(tx)),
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
