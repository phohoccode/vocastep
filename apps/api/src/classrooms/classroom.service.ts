import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { ClassroomRepository } from './classroom.repository';
import type {
  ClassroomQueryDto,
  CreateClassroomDto,
  UpdateClassroomDto,
} from './classroom.dto';
import type { PaginationDto } from '../content/content.dto';
import { ResponsePayload } from '../common/http/api-response';

export const JOIN_CODE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const hashJoinCode = (code: string) =>
  createHash('sha256').update(code).digest('hex');
function page<T>(
  { rows, total }: { rows: T[]; total: number },
  q: PaginationDto,
) {
  return new ResponsePayload(rows, {
    page: q.page,
    limit: q.limit,
    total,
    totalPages: Math.ceil(total / q.limit),
  });
}
@Injectable()
export class ClassroomService {
  constructor(private readonly repository: ClassroomRepository) {}
  create(teacherId: string, data: CreateClassroomDto) {
    return this.repository.transaction(async (tx) => {
      const classroom = await tx.create(teacherId, data);
      await tx.audit(teacherId, 'classroom.create', classroom.id);
      return classroom;
    });
  }
  async list(teacherId: string, query: ClassroomQueryDto) {
    return page(await this.repository.list(teacherId, query), query);
  }
  detail(teacherId: string, id: string) {
    return this.repository.transaction((tx) => tx.owned(teacherId, id));
  }
  async roster(teacherId: string, id: string, query: PaginationDto) {
    return page(await this.repository.roster(teacherId, id, query), query);
  }
  update(teacherId: string, id: string, data: UpdateClassroomDto) {
    return this.repository.transaction(async (tx) => {
      await tx.owned(teacherId, id);
      const classroom = await tx.update(teacherId, id, data);
      await tx.audit(teacherId, 'classroom.update', id);
      return classroom;
    });
  }
  lifecycle(teacherId: string, id: string, archive: boolean) {
    return this.repository.transaction(async (tx) => {
      await tx.owned(teacherId, id);
      const classroom = await tx.update(
        teacherId,
        id,
        archive
          ? {
              status: 'ARCHIVED',
              archivedAt: new Date(),
              joinCodeEnabled: false,
              joinCodeHash: null,
              joinCodeExpiresAt: null,
            }
          : { status: 'ACTIVE', archivedAt: null },
      );
      await tx.audit(
        teacherId,
        archive ? 'classroom.archive' : 'classroom.unarchive',
        id,
      );
      return classroom;
    });
  }
  rotate(teacherId: string, id: string) {
    // Each retry generates a fresh code; rollback discards its hash and audit atomically.
    return this.repository.transaction(async (tx) => {
      const classroom = await tx.owned(teacherId, id);
      if (classroom.status !== 'ACTIVE') throw new ConflictException();
      const code = randomBytes(16).toString('hex');
      const now = new Date();
      const expiresAt = new Date(now.getTime() + JOIN_CODE_TTL_MS);
      await tx.update(teacherId, id, {
        joinCodeHash: hashJoinCode(code),
        joinCodeEnabled: true,
        joinCodeExpiresAt: expiresAt,
        joinCodeRotatedAt: now,
      });
      await tx.audit(teacherId, 'classroom.join-code.rotate', id);
      return { classroomId: id, code, expiresAt };
    });
  }
  disable(teacherId: string, id: string) {
    return this.repository.transaction(async (tx) => {
      await tx.owned(teacherId, id);
      const classroom = await tx.update(teacherId, id, {
        joinCodeHash: null,
        joinCodeEnabled: false,
        joinCodeExpiresAt: null,
      });
      await tx.audit(teacherId, 'classroom.join-code.disable', id);
      return classroom;
    });
  }
  remove(teacherId: string, id: string, membershipId: string) {
    return this.repository.transaction(async (tx) => {
      await tx.owned(teacherId, id);
      const membership = await tx.remove(
        teacherId,
        id,
        membershipId,
        new Date(),
      );
      await tx.audit(teacherId, 'classroom.member.remove', id);
      return membership;
    });
  }
  join(studentId: string, code: string) {
    return this.repository.transaction(async (tx) => {
      const now = new Date();
      const classroom = await tx.eligibleCode(hashJoinCode(code), now);
      if (!classroom) throw new NotFoundException();
      const membership = await tx.join(studentId, classroom.id, now);
      return { ...membership, classroom };
    });
  }
  async studentList(studentId: string, query: PaginationDto) {
    return page(await this.repository.studentList(studentId, query), query);
  }
  studentDetail(studentId: string, id: string) {
    return this.repository.studentDetail(studentId, id);
  }
}
