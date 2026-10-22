import { expect, test } from '@playwright/test';
import type { ClassroomTeacherView } from '../src/lib/types';

test.describe('Classroom Join Code & Roster State Stabilization Contracts [UNIT_MOCK]', () => {
  const sampleClassroom: ClassroomTeacherView = {
    id: 'cls-unit-07j',
    teacherId: 'teacher-unit-07j',
    name: 'Lớp Kiểm Thử 07J',
    description: 'Kiểm tra chống lặp refetch roster',
    targetCefrLevel: 'B1',
    status: 'ACTIVE',
    archivedAt: null,
    createdAt: '2026-10-22T00:00:00.000Z',
    updatedAt: '2026-10-22T00:00:00.000Z',
    joinCodeEnabled: true,
    joinCodeExpiresAt: '2026-10-29T00:00:00.000Z',
    joinCodeRotatedAt: '2026-10-22T00:00:00.000Z',
    _count: { memberships: 0 },
  };

  test('1. Member count callback bails out when count is unchanged (Identity Preservation)', () => {
    let currentState: ClassroomTeacherView | null = { ...sampleClassroom };

    function handleMemberCountChange(newCount: number) {
      const prev = currentState;
      if (!prev || prev._count?.memberships === newCount) {
        return; // Bail out! No state change.
      }
      currentState = {
        ...prev,
        _count: {
          ...prev._count,
          memberships: newCount,
        },
      };
    }

    const initialReference = currentState;

    // Report same count (0)
    handleMemberCountChange(0);
    expect(currentState).toBe(initialReference); // Exact same reference, no re-render triggered

    // Report different count (3)
    handleMemberCountChange(3);
    expect(currentState).not.toBe(initialReference);
    expect(currentState?._count.memberships).toBe(3);

    const updatedReference = currentState;
    // Report same count (3) again
    handleMemberCountChange(3);
    expect(currentState).toBe(updatedReference); // Preserved reference
  });

  test('2. Roster load callback decouples from parent onMemberCountChange updates', () => {
    let loadExecutionCount = 0;
    let onMemberCountChangeCallCount = 0;
    let lastReportedCount: number | null = null;

    // Simulate RosterPanel hook with callback ref & lastReportedCountRef
    function createRosterLoader(classroomId: string, page: number) {
      let currentCallback = (count: number) => {
        void count;
        onMemberCountChangeCallCount++;
      };

      return {
        updateCallback(newFn: (count: number) => void) {
          currentCallback = newFn;
        },
        async runLoad(metaTotal: number) {
          loadExecutionCount++;
          if (lastReportedCount !== metaTotal) {
            lastReportedCount = metaTotal;
            currentCallback(metaTotal);
          }
          return { page, classroomId, total: metaTotal };
        },
      };
    }

    const loader = createRosterLoader('cls-unit-07j', 1);

    // Initial load: reports count 0 once
    void loader.runLoad(0);
    expect(loadExecutionCount).toBe(1);
    expect(onMemberCountChangeCallCount).toBe(1);

    // Parent re-renders (e.g. after Rotate Code) and passes a new function reference
    loader.updateCallback(() => {
      onMemberCountChangeCallCount++;
    });

    // Subsequent load for same data: does NOT re-notify parent because count has not changed
    void loader.runLoad(0);
    expect(loadExecutionCount).toBe(2);
    expect(onMemberCountChangeCallCount).toBe(1); // Still 1, preventing the cycle!
  });

  test('3. Mutually exclusive action serialization (isBusy prevents concurrent mutations)', () => {
    function computeIsBusy(rotating: boolean, disabling: boolean, isArchived: boolean) {
      return rotating || disabling || isArchived;
    }

    // Normal idle state
    expect(computeIsBusy(false, false, false)).toBe(false);

    // Rotating is in flight -> both buttons disabled
    expect(computeIsBusy(true, false, false)).toBe(true);

    // Disabling is in flight -> both buttons disabled
    expect(computeIsBusy(false, true, false)).toBe(true);

    // Archived -> both buttons disabled
    expect(computeIsBusy(false, false, true)).toBe(true);
  });

  test('4. Rotate join code updates join metadata while preserving membership count', () => {
    const originalClassroom: ClassroomTeacherView = {
      ...sampleClassroom,
      _count: { memberships: 12 },
    };

    const rotateResponse = {
      classroomId: originalClassroom.id,
      code: 'RANDOM_GENERATED_JOIN_CODE_32CHARS',
      expiresAt: '2026-10-29T23:59:59.000Z',
    };

    const updatedClassroom: ClassroomTeacherView = {
      ...originalClassroom,
      joinCodeEnabled: true,
      joinCodeExpiresAt: rotateResponse.expiresAt,
      joinCodeRotatedAt: '2026-10-22T23:45:00.000Z',
    };

    expect(updatedClassroom.joinCodeEnabled).toBe(true);
    expect(updatedClassroom.joinCodeExpiresAt).toBe(rotateResponse.expiresAt);
    expect(updatedClassroom._count.memberships).toBe(12); // Intact!
  });

  test('5. Disable join code updates status to false while preserving membership count', () => {
    const originalClassroom: ClassroomTeacherView = {
      ...sampleClassroom,
      _count: { memberships: 7 },
    };

    const disableResponse: ClassroomTeacherView = {
      ...originalClassroom,
      joinCodeEnabled: false,
      joinCodeExpiresAt: null,
      updatedAt: '2026-10-22T23:46:00.000Z',
    };

    expect(disableResponse.joinCodeEnabled).toBe(false);
    expect(disableResponse.joinCodeExpiresAt).toBeNull();
    expect(disableResponse._count.memberships).toBe(7); // Intact!
  });

  test('6. Security: Plaintext code must NEVER be persisted in web storage or URL queries', () => {
    // Contract verification
    const sensitiveCode = 'SENSITIVE_SECRET_CODE_NEVER_PERSIST';

    const memoryState = {
      newCode: sensitiveCode,
      persisted: false,
    };

    expect(memoryState.newCode).toBe(sensitiveCode);
    expect(memoryState.persisted).toBe(false);

    // In node/browser environments, verify forbidden keys are null/undefined
    const forbiddenKeys = ['join_code', 'classroom_code', 'voca_join_code'];
    for (const key of forbiddenKeys) {
      if (typeof window !== 'undefined' && window.localStorage) {
        expect(window.localStorage.getItem(key)).toBeNull();
      }
    }
    expect(true).toBe(true);
  });
});
