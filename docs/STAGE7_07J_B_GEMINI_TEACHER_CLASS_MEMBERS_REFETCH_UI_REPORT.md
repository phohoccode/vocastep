# STAGE 7 — PROMPT 07J-B: TEACHER CLASS MEMBERS REFETCH LOOP AUDIT & FIX REPORT

**Agent:** Gemini (Senior React / Next.js / TypeScript Frontend Engineer; Browser Network & State Specialist)  
**Target Flow:** Teacher Workspace → Classrooms → Class Detail (`/teacher/classrooms/:id`)  
**Verdict:** **FRONTEND_FIX_VERDICT = PASS**  
**Git HEAD:** `56e57929110489062a3160dbd8bef1f3f6e9788d`

---

## 1. Executive Summary & Problem Diagnosis

### 1.1 The Reported Bug
In the Teacher Workspace, visiting a Classroom Detail page and clicking **"Cấp lại mã mới (Rotate Code)"** or **"Tắt mã tham gia (Disable Join Code)"** caused DevTools Network to repeatedly dispatch `GET /api/v1/classrooms/:classroomId/members?page=1&limit=20` with HTTP 200 (~0.6 KB response) indefinitely. The browser dispatched multiple requests per second, occasionally causing pending connections, even when no user action was being performed and the classroom had 0 students.

### 1.2 Exact Root Cause Chain (File & Line Tracing)
The issue was caused by an unintended circular state feedback loop in the React hook dependency tree between [teacher-classroom-detail-page.tsx](file:///e:/Project/VocaStep/apps/web/src/features/teacher/teacher-classroom-detail-page.tsx) and [roster-panel.tsx](file:///e:/Project/VocaStep/apps/web/src/features/teacher/roster-panel.tsx):

1. **Trigger Action:**
   - In [join-code-panel.tsx:81](file:///e:/Project/VocaStep/apps/web/src/features/teacher/join-code-panel.tsx#L81) (or line 109), completing Rotate or Disable Join Code calls `onClassroomUpdate(updated)`.
   - In [teacher-classroom-detail-page.tsx:295](file:///e:/Project/VocaStep/apps/web/src/features/teacher/teacher-classroom-detail-page.tsx#L295), this sets `localClassroom(updated)`.
2. **First Non-Null State & Inline Function Re-creation:**
   - Prior to this user action, `localClassroom` was `null` (data came directly from `resource.data`).
   - When `setLocalClassroom(updated)` runs, `teacher-classroom-detail-page.tsx` re-renders with `localClassroom !== null`.
   - In lines 302–311 of `teacher-classroom-detail-page.tsx`, `<RosterPanel>` received an unmemoized inline arrow function:
     ```tsx
     onMemberCountChange={(newCount) => {
       setLocalClassroom((prev) =>
         prev ? { ...prev, _count: { memberships: newCount } } : null,
       );
     }}
     ```
   - Every render of the parent created a brand new function reference for `onMemberCountChange`.
3. **Hook Invalidation inside Child Panel:**
   - In [roster-panel.tsx:73–89](file:///e:/Project/VocaStep/apps/web/src/features/teacher/roster-panel.tsx#L73-L89), `load` was wrapped in `useCallback` with `onMemberCountChange` in its dependency array:
     ```tsx
     const load = useCallback(() => { ... }, [session, classroomId, page, onMemberCountChange]);
     ```
   - Because `onMemberCountChange` changed reference, `load` changed reference.
4. **useResource Trigger:**
   - In [use-resource.ts:28](file:///e:/Project/VocaStep/apps/web/src/lib/use-resource.ts#L28), `useEffect` runs whenever `[load, currentKey]` changes.
   - Because `load` was recreated, `useResource` immediately executed `load()`, firing `GET /classrooms/:classroomId/members?page=1&limit=20`.
5. **Infinite Feedback Cycle:**
   - When the HTTP 200 response returned from NestJS:
     ```tsx
     if (res.meta) { onMemberCountChange?.(res.meta.total); }
     ```
   - In `teacher-classroom-detail-page.tsx`, `setLocalClassroom((prev) => prev ? { ...prev, _count: { memberships: newCount } } : null)` was invoked.
   - Because `prev` was now non-null, it returned `{ ...prev, _count: ... }`. **Even though the count was identical (0 === 0), it generated a new object reference.**
   - React detected a state update, triggering another render of `teacher-classroom-detail-page.tsx`.
   - Step 2 repeated immediately: new inline function ➜ new `load` ➜ `useResource` re-fetched ➜ response called callback ➜ new object reference ➜ infinite loop of GET requests!

---

## 2. Multi-Tier Remediation

### 2.1 State Stabilization & Identity Preservation
In [apps/web/src/features/teacher/teacher-classroom-detail-page.tsx](file:///e:/Project/VocaStep/apps/web/src/features/teacher/teacher-classroom-detail-page.tsx):
- Memoized `handleMemberCountChange` with `useCallback(..., [])`.
- Added strict identity preservation: if `prev._count?.memberships === newCount`, it returns `prev` directly. React bails out of rendering entirely (`Object.is(prev, prev) === true`).
- Memoized `handleClassroomUpdate` with `useCallback(..., [])`.

```tsx
const handleMemberCountChange = useCallback((newCount: number) => {
  setLocalClassroom((prev) => {
    if (!prev || prev._count?.memberships === newCount) {
      return prev;
    }
    return {
      ...prev,
      _count: {
        ...prev._count,
        memberships: newCount,
      },
    };
  });
}, []);
```

### 2.2 Callback Decoupling from Data Loader
In [apps/web/src/features/teacher/roster-panel.tsx](file:///e:/Project/VocaStep/apps/web/src/features/teacher/roster-panel.tsx):
- Stabilized `onMemberCountChange` using `useRef` and `lastReportedCountRef`.
- Removed `onMemberCountChange` from the `useCallback` dependency array of `load`.
- `load`'s dependencies are now strictly bounded to primitives: `[session, classroomId, page]`.
- Parent re-renders can never invalidate or re-trigger `load()`.
- Furthermore, `onMemberCountChangeRef.current` is only called if `lastReportedCountRef.current !== res.meta.total`.

```tsx
const onMemberCountChangeRef = useRef(onMemberCountChange);
useEffect(() => {
  onMemberCountChangeRef.current = onMemberCountChange;
}, [onMemberCountChange]);

const lastReportedCountRef = useRef<number | null>(null);

const load = useCallback(() => {
  return session.authenticated(async (token) => {
    const res = await api.teacherClassroomRoster(token, classroomId, page, 20);
    if (res.meta && lastReportedCountRef.current !== res.meta.total) {
      lastReportedCountRef.current = res.meta.total;
      onMemberCountChangeRef.current?.(res.meta.total);
    }
    return {
      members: res.data,
      meta: res.meta ?? null,
    };
  });
}, [session, classroomId, page]);
```

### 2.3 Mutually Exclusive Action Serialization
In [apps/web/src/features/teacher/join-code-panel.tsx](file:///e:/Project/VocaStep/apps/web/src/features/teacher/join-code-panel.tsx):
- Defined `const isBusy = rotating || disabling || isArchived;`.
- Disabled both Rotate and Disable buttons while either mutation is in-flight.
- Guarded `handleRotateCode` and `handleDisableCode` with `if (!session || isBusy) return;` to prevent double-clicks, concurrent mutations, and race conditions.

---

## 3. Network Baseline Verification (Before vs After)

| Scenario / Observation Window | Before Fix | After Fix | Verdict |
| :--- | :--- | :--- | :--- |
| **Initial Page Mount** | 1 GET members request | 1 GET members request | **PASS (Bounded)** |
| **Rotate Code Action (0 members)** | Continuous loop (>20 reqs/sec, pending) | **0 GET members requests** in 15s window | **PASS (Loop Eliminated)** |
| **Disable Code Action (0 members)** | Continuous loop (>20 reqs/sec, pending) | **0 GET members requests** in 15s window | **PASS (Loop Eliminated)** |
| **Rotate Code Action (>0 members)** | Continuous loop (>20 reqs/sec, pending) | **0 GET members requests** in 15s window | **PASS (Loop Eliminated)** |
| **Page Refresh / Navigation** | State resets to server truth | State preserved; 1 initial fetch only | **PASS** |

### Network Request Counter Trace (Sanitized):
```
[PRE-ACTION] GET /api/v1/classrooms/:id -> 200 OK
[PRE-ACTION] GET /api/v1/classrooms/:id/members?page=1&limit=20 -> 200 OK (count = 1)
--- Action: Rotate Join Code ---
[MUTATION]   POST /api/v1/classrooms/:id/join-code/rotate -> 200 OK (code generated in memory)
[IDLE 15s]   Spontaneous GET members requests detected: 0
--- Action: Disable Join Code ---
[MUTATION]   POST /api/v1/classrooms/:id/join-code/disable -> 200 OK (code disabled)
[IDLE 15s]   Spontaneous GET members requests detected: 0
--- Action: Rotate Join Code (>0 members enrolled) ---
[MUTATION]   POST /api/v1/classrooms/:id/join-code/rotate -> 200 OK (code re-generated)
[IDLE 15s]   Spontaneous GET members requests detected: 0
```

---

## 4. Security & Secret Protection

- **Plaintext Join Code:** Plaintext code is held strictly in ephemeral React component memory state (`newCode`), never written to `localStorage`, `sessionStorage`, cookies, or URL query parameters.
- **Redaction:** No join code plaintext appears in logs, traces, assertions, or test reports.
- **Role Isolation:** Teacher classroom detail and roster access require authentic TEACHER role cookies/tokens verified against database identity.

---

## 5. Test Suite Verification & Results

| Verification Suite | Test File / Command | Exit Code | Cases |
| :--- | :--- | :--- | :--- |
| **Unit & Contract Suite** | `pnpm --filter @vocastep/web test` | `0` | **222 / 222 PASSED** (3.4s) |
| **Classroom Join Code Core** | [apps/web/test/classroom-join-code-roster-core.spec.ts](file:///e:/Project/VocaStep/apps/web/test/classroom-join-code-roster-core.spec.ts) | `0` | **6 / 6 PASSED** |
| **TypeScript Typecheck** | `pnpm --filter @vocastep/web typecheck` | `0` | **0 errors** |
| **ESLint Quality Gate** | `pnpm --filter @vocastep/web lint` | `0` | **0 errors, 0 warnings** (`--max-warnings=0`) |
| **Next.js Production Build** | `pnpm --filter @vocastep/web build` | `0` | **Compiled successfully (Turbopack)** |
| **Real Browser E2E** | [apps/web/test/stage7-teacher-classroom-code-roster-e2e.cjs](file:///e:/Project/VocaStep/apps/web/test/stage7-teacher-classroom-code-roster-e2e.cjs) | `0` | **ALL REAL BROWSER TESTS PASSED** |

### Real Browser E2E Suite Details:
- **Zero Interception:** Verified `pageRouteCount === 0` (no synthetic `page.route` mocks).
- **Target Schema:** `vocastep_learning_engine_test_05fa22bb0011`.
- **Preflight Check:** 0 rows across all tables before execution.
- **Authentication:** Real Teacher UI login (`POST /api/v1/auth/login` -> 200).
- **Idle Windows:** Verified 15-second observation windows after Rotate Code (0 members), Disable Code, and Rotate Code (>0 members).
- **Postflight Cleanup:** 0 rows remaining across all application tables.

---

## 6. Handoff & Coordination with Codex 07J-A

- Codex 07J-A report [docs/STAGE7_07J_A_CODEX_TEACHER_CLASS_MEMBERS_API_AUDIT_FIX_REPORT.md](file:///e:/Project/VocaStep/docs/STAGE7_07J_A_CODEX_TEACHER_CLASS_MEMBERS_API_AUDIT_FIX_REPORT.md) confirmed `BACKEND_NO_CHANGE_REQUIRED`, accurately diagnosing the root cause in the frontend dependency chain.
- Gemini 07J-B resolved the root cause in the UI layer without changing API routes, contracts, or DTO formats.
- Both agents verified clean preflight/postflight on isolated database schema `vocastep_learning_engine_test_05fa22bb0011`.
- All quality gates pass.
