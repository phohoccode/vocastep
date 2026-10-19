import { ConflictException, Injectable } from '@nestjs/common';
import { ResponsePayload } from '../common/http/api-response';
import type { PaginationDto } from '../content/content.dto';
import { AttendanceRepository } from './attendance.repository';
import type {
  AttendanceQueryDto,
  CreateAttendanceDto,
  MarkAttendanceDto,
} from './attendance.dto';
function page<T>(r: { rows: T[]; total: number }, q: PaginationDto) {
  return new ResponsePayload(r.rows, {
    page: q.page,
    limit: q.limit,
    total: r.total,
    totalPages: Math.ceil(r.total / q.limit),
  });
}
@Injectable()
export class AttendanceService {
  constructor(private readonly repository: AttendanceRepository) {}
  create(teacherId: string, classroomId: string, input: CreateAttendanceDto) {
    return this.repository.transaction(async (unit) => {
      const classroom = await unit.classrooms.owned(teacherId, classroomId);
      if (classroom.status !== 'ACTIVE') throw new ConflictException();
      const startsAt = new Date(input.startsAt);
      const existing = await unit.existing(classroomId, startsAt);
      if (existing) {
        if (existing.title !== input.title) throw new ConflictException();
        return existing;
      }
      const session = await unit.create(
        teacherId,
        classroomId,
        input.title,
        startsAt,
      );
      await unit.audit(teacherId, 'attendance.create', session.id);
      return session;
    });
  }
  list(teacherId: string, q: AttendanceQueryDto, classroomId?: string) {
    return this.repository.transaction(async (unit) =>
      page(await unit.list(teacherId, q, classroomId), q),
    );
  }
  detail(teacherId: string, id: string, q: PaginationDto) {
    return this.repository.transaction(async (unit) => {
      const session = await unit.owned(teacherId, id);
      const r = await unit.roster(teacherId, session, q);
      return {
        session,
        summary: r.summary,
        roster: {
          items: r.rows,
          meta: {
            page: q.page,
            limit: q.limit,
            total: r.total,
            totalPages: Math.ceil(r.total / q.limit),
          },
        },
      };
    });
  }
  mark(
    teacherId: string,
    id: string,
    studentId: string,
    input: MarkAttendanceDto,
  ) {
    return this.repository.transaction(async (unit) => {
      const session = await unit.owned(teacherId, id);
      const classroom = await unit.classrooms.owned(
        teacherId,
        session.classroomId,
      );
      if (session.status !== 'OPEN' || classroom.status !== 'ACTIVE')
        throw new ConflictException();
      const record = await unit.mark(teacherId, session, studentId, input);
      await unit.audit(teacherId, 'attendance.mark', id);
      return record;
    });
  }
  close(teacherId: string, id: string) {
    return this.repository.transaction(async (unit) => {
      const session = await unit.owned(teacherId, id);
      if (session.status === 'CLOSED') return session;
      const result = await unit.close(teacherId, id);
      await unit.audit(teacherId, 'attendance.close', id);
      return result;
    });
  }
  history(studentId: string, q: PaginationDto) {
    return this.repository.transaction(async (unit) =>
      page(await unit.history(studentId, q), q),
    );
  }
}
