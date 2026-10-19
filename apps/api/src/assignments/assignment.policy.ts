import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client';

export function studentAssignmentWhere(
  studentId: string,
): Prisma.AssignmentWhereInput {
  return {
    status: 'PUBLISHED',
    publishedAt: { lte: new Date() },
    teacher: { role: 'TEACHER', status: 'ACTIVE' },
    OR: [
      { studentTargets: { some: { studentId } } },
      {
        classroomTargets: {
          some: {
            classroom: {
              status: 'ACTIVE',
              memberships: { some: { studentId, status: 'ACTIVE' } },
            },
          },
        },
      },
    ],
  };
}

/** Used by assignments AND every generic Learning operation in its own transaction. */
export async function requireAssignmentAccess(
  tx: Prisma.TransactionClient,
  studentId: string,
  id: string,
  write: boolean,
) {
  const assignment = await tx.assignment.findFirst({
    where: { id, ...studentAssignmentWhere(studentId) },
  });
  if (!assignment) throw new NotFoundException();
  if (write && assignment.dueAt && assignment.dueAt <= new Date())
    throw new ConflictException();
  return assignment;
}
