import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PublicationService } from '../admin/publication.service';
import { LearningService } from '../learning/learning.service';
import { ResponsePayload } from '../common/http/api-response';
import type { PaginationDto } from '../content/content.dto';
import {
  AssignmentRepository,
  type AssignmentRecord,
  type AssignmentUnitOfWork,
} from './assignment.repository';
import type {
  AssignmentQueryDto,
  CreateAssignmentDto,
  UpdateAssignmentDto,
} from './assignment.dto';
import {
  assignmentProgress,
  learnerAssignmentView,
} from './assignment.progress';

function page<T>(rows: T[], total: number, q: PaginationDto) {
  return new ResponsePayload(rows, {
    page: q.page,
    limit: q.limit,
    total,
    totalPages: Math.ceil(total / q.limit),
  });
}
@Injectable()
export class AssignmentService {
  constructor(
    private readonly repository: AssignmentRepository,
    private readonly learning: LearningService,
    private readonly publication: PublicationService,
  ) {}
  private async validate(
    unit: AssignmentUnitOfWork,
    teacherId: string,
    data: Pick<AssignmentRecord, 'topicId' | 'targetCefrLevel' | 'dueAt'>,
    classes: string[],
    students: string[],
    publish: boolean,
  ) {
    if (data.dueAt && data.dueAt <= new Date()) throw new BadRequestException();
    if (!(await unit.targetsValid(teacherId, classes, students)))
      throw new NotFoundException();
    const topic = await unit.topic(data.topicId);
    if (!topic) throw new NotFoundException();
    if (topic.cefrLevel !== data.targetCefrLevel)
      throw new BadRequestException();
    if (publish) {
      if (!classes.length && !students.length) throw new BadRequestException();
      if (
        topic.status !== 'PUBLISHED' ||
        !topic.publishedAt ||
        topic.publishedAt > new Date() ||
        this.publication.topicIssues(topic).length
      )
        throw new BadRequestException();
    }
  }
  create(teacherId: string, input: CreateAssignmentDto) {
    return this.repository.transaction(async (unit) => {
      const { classroomIds = [], studentIds = [], dueAt, ...fields } = input;
      const data = { ...fields, dueAt: dueAt ? new Date(dueAt) : null };
      await this.validate(
        unit,
        teacherId,
        data,
        classroomIds,
        studentIds,
        false,
      );
      const row = await unit.create({ ...data, teacherId });
      await unit.targets(teacherId, row.id, classroomIds, studentIds);
      await unit.audit(teacherId, 'assignment.create', row.id);
      return unit.owned(teacherId, row.id);
    });
  }
  update(teacherId: string, id: string, input: UpdateAssignmentDto) {
    return this.repository.transaction(async (unit) => {
      const current = await unit.owned(teacherId, id);
      if (current.status !== 'DRAFT') throw new ConflictException();
      const {
        classroomIds = current.classroomTargets.map((t) => t.classroomId),
        studentIds = current.studentTargets.map((t) => t.studentId),
        dueAt,
        ...fields
      } = input;
      const data = {
        ...fields,
        ...(dueAt !== undefined
          ? { dueAt: dueAt ? new Date(dueAt) : null }
          : {}),
      };
      await this.validate(
        unit,
        teacherId,
        { ...current, ...data },
        classroomIds,
        studentIds,
        false,
      );
      await unit.update(teacherId, id, data);
      await unit.targets(teacherId, id, classroomIds, studentIds);
      await unit.audit(teacherId, 'assignment.update', id);
      return unit.owned(teacherId, id);
    });
  }
  publish(teacherId: string, id: string) {
    return this.repository.transaction(async (unit) => {
      const current = await unit.owned(teacherId, id);
      if (current.status !== 'DRAFT') throw new ConflictException();
      await this.validate(
        unit,
        teacherId,
        current,
        current.classroomTargets.map((t) => t.classroomId),
        current.studentTargets.map((t) => t.studentId),
        true,
      );
      await unit.update(teacherId, id, {
        status: 'PUBLISHED',
        publishedAt: new Date(),
      });
      await unit.audit(teacherId, 'assignment.publish', id);
      return unit.owned(teacherId, id);
    });
  }
  archive(teacherId: string, id: string) {
    return this.repository.transaction(async (unit) => {
      const current = await unit.owned(teacherId, id);
      if (current.status !== 'ARCHIVED') {
        await unit.update(teacherId, id, {
          status: 'ARCHIVED',
          archivedAt: new Date(),
        });
        await unit.audit(teacherId, 'assignment.archive', id);
      }
      return unit.owned(teacherId, id);
    });
  }
  detail(teacherId: string, id: string) {
    return this.repository.transaction((unit) => unit.owned(teacherId, id));
  }
  list(teacherId: string, q: AssignmentQueryDto) {
    return this.repository.transaction(async (unit) => {
      const r = await unit.teacherList(teacherId, q);
      return page(r.rows, r.total, q);
    });
  }
  results(teacherId: string, id: string, q: PaginationDto) {
    return this.repository.transaction(async (unit) => {
      const r = await unit.results(teacherId, id, q);
      return page(
        r.rows.map((s) => ({
          student: { id: s.id, displayName: s.displayName },
          progress: assignmentProgress(r.assignment, s.learningSessions),
        })),
        r.total,
        q,
      );
    });
  }
  learnerList(studentId: string, q: PaginationDto) {
    return this.repository.transaction(async (unit) => {
      const r = await unit.learnerList(studentId, q);
      return page(
        r.rows.map((a) => ({
          ...learnerAssignmentView(a),
          progress: assignmentProgress(a, a.sessions),
          latestSessionId: a.sessions[0]?.id ?? null,
        })),
        r.total,
        q,
      );
    });
  }
  learnerDetail(studentId: string, id: string) {
    return this.repository.transaction(async (unit) => {
      const a = await unit.accessible(studentId, id);
      const runs = await unit.runs(studentId, id);
      return {
        ...learnerAssignmentView(a),
        progress: assignmentProgress(a, runs),
        latestSessionId: runs[0]?.id ?? null,
      };
    });
  }
  start(studentId: string, id: string, retry = false) {
    return this.repository.transaction(async (unit) => {
      const a = await unit.accessible(studentId, id, true);
      const runs = await unit.runs(studentId, id);
      const active = runs.find((s) => s.status === 'ACTIVE');
      if (active)
        return this.learning.sessionInStore(
          studentId,
          active.id,
          unit.learning,
        );
      if (runs.length && !retry)
        return this.learning.sessionInStore(
          studentId,
          runs[0].id,
          unit.learning,
        );
      if (runs.length >= a.maxRuns) throw new ConflictException();
      return this.learning.createInStore(
        studentId,
        { topicSlug: a.topic.slug, targetLevel: a.targetCefrLevel },
        unit.learning,
        id,
      );
    });
  }
}
