'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { api, ApiClientError } from '@/lib/api-client';
import type {
  CefrCode,
  ClassroomTeacherView,
  TeacherAssignmentView,
  Topic,
  UpdateAssignmentInput,
} from '@/lib/types';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { AlertCircle, Check, GraduationCap, Pencil, Users } from 'lucide-react';

interface EditAssignmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assignment: TeacherAssignmentView;
  onSuccess: (updated: TeacherAssignmentView) => void;
}

interface StudentOption {
  id: string;
  displayName: string;
  classroomName: string;
}

export function EditAssignmentDialog({
  open,
  onOpenChange,
  assignment,
  onSuccess,
}: EditAssignmentDialogProps) {
  const { session } = useAuth();

  // Form fields
  const [title, setTitle] = useState(assignment.title);
  const [instructions, setInstructions] = useState(
    assignment.instructions || '',
  );
  const [selectedTopicId, setSelectedTopicId] = useState(assignment.topicId);
  const [targetCefrLevel, setTargetCefrLevel] = useState<CefrCode>(
    assignment.targetCefrLevel,
  );
  const [dueDateLocal, setDueDateLocal] = useState('');
  const [maxRuns, setMaxRuns] = useState<number>(assignment.maxRuns);
  const [passPercent, setPassPercent] = useState<string>(
    assignment.passPercent != null ? String(assignment.passPercent) : '',
  );
  const [selectedClassroomIds, setSelectedClassroomIds] = useState<string[]>(
    assignment.classroomTargets.map((ct) => ct.classroomId),
  );
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>(
    assignment.studentTargets.map((st) => st.studentId),
  );

  // Async dependencies
  const [topics, setTopics] = useState<Topic[]>([]);
  const [classrooms, setClassrooms] = useState<ClassroomTeacherView[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [loadingDependencies, setLoadingDependencies] = useState(false);

  // Submission state
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function resetToAssignment(a: TeacherAssignmentView) {
    setTitle(a.title);
    setInstructions(a.instructions || '');
    setSelectedTopicId(a.topicId);
    setTargetCefrLevel(a.targetCefrLevel);
    setMaxRuns(a.maxRuns);
    setPassPercent(a.passPercent != null ? String(a.passPercent) : '');
    setSelectedClassroomIds(a.classroomTargets.map((ct) => ct.classroomId));
    setSelectedStudentIds(a.studentTargets.map((st) => st.studentId));

    if (a.dueAt) {
      try {
        const d = new Date(a.dueAt);
        const pad = (n: number) => String(n).padStart(2, '0');
        const local = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
        setDueDateLocal(local);
      } catch {
        setDueDateLocal('');
      }
    } else {
      setDueDateLocal('');
    }
    setError(null);
  }

  function handleOpenChange(next: boolean) {
    if (!submitting) {
      if (next) {
        resetToAssignment(assignment);
        setLoadingDependencies(true);
      }
      onOpenChange(next);
    }
  }

  // Load real topics and teacher classrooms
  useEffect(() => {
    if (!open || !session) return;

    let active = true;

    async function loadData() {
      try {
        const [topicsRes, classroomsRes] = await Promise.all([
          api.topics(assignment.targetCefrLevel, 1, 50),
          session!.authenticated((token) =>
            api.teacherClassrooms(token, {
              status: 'ACTIVE',
              page: 1,
              limit: 50,
            }),
          ),
        ]);

        if (!active) return;
        setTopics(topicsRes.data);
        setClassrooms(classroomsRes.data);

        // Fetch students
        const studentMap = new Map<string, StudentOption>();
        for (const cls of classroomsRes.data) {
          try {
            const rosterRes = await session!.authenticated((token) =>
              api.teacherClassroomRoster(token, cls.id, 1, 50),
            );
            for (const member of rosterRes.data) {
              if (!studentMap.has(member.student.id)) {
                studentMap.set(member.student.id, {
                  id: member.student.id,
                  displayName: member.student.displayName,
                  classroomName: cls.name,
                });
              }
            }
          } catch {
            // Ignore partial errors
          }
        }

        if (active) {
          setStudents(Array.from(studentMap.values()));
        }
      } catch {
        // Soft fail
      } finally {
        if (active) setLoadingDependencies(false);
      }
    }

    void loadData();

    return () => {
      active = false;
    };
  }, [open, session, assignment.targetCefrLevel]);

  function handleTopicChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const topicId = e.target.value;
    setSelectedTopicId(topicId);
    const found = topics.find((t) => t.id === topicId);
    if (found) {
      setTargetCefrLevel(found.level.code);
    }
  }

  function toggleClassroom(id: string) {
    setSelectedClassroomIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function toggleStudent(id: string) {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!session || submitting) return;

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Vui lòng nhập tiêu đề bài tập.');
      return;
    }

    let isoDueDate: string | null = null;
    if (dueDateLocal) {
      const parsed = new Date(dueDateLocal);
      if (isNaN(parsed.getTime())) {
        setError('Hạn nộp không đúng định dạng thời gian.');
        return;
      }
      if (parsed.getTime() <= Date.now()) {
        setError('Hạn nộp bài phải ở thời điểm tương lai.');
        return;
      }
      isoDueDate = parsed.toISOString();
    }

    let parsedPassPercent: number | null = null;
    if (passPercent.trim()) {
      const p = Number(passPercent);
      if (isNaN(p) || p < 0 || p > 100) {
        setError('Tỷ lệ điểm đạt phải từ 0% đến 100%.');
        return;
      }
      parsedPassPercent = Math.round(p);
    }

    const payload: UpdateAssignmentInput = {
      title: trimmedTitle,
      instructions: instructions.trim() ? instructions.trim() : null,
      topicId: selectedTopicId,
      targetCefrLevel,
      dueAt: isoDueDate,
      maxRuns: Number(maxRuns),
      passPercent: parsedPassPercent,
      classroomIds: selectedClassroomIds,
      studentIds: selectedStudentIds,
    };

    setSubmitting(true);
    setError(null);

    try {
      const res = await session.authenticated(async (token) =>
        api.updateAssignment(token, assignment.id, payload),
      );
      onOpenChange(false);
      onSuccess(res.data);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(
          err.message || 'Không thể cập nhật bài tập. Vui lòng thử lại.',
        );
      } else {
        setError('Đã xảy ra lỗi kết nối khi cập nhật bài tập.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <form onSubmit={handleSubmit} className="space-y-5">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold">
              <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Pencil aria-hidden className="size-4" />
              </span>
              Chỉnh sửa bài tập (Bản nháp)
            </DialogTitle>
            <DialogDescription className="text-sm text-text-muted">
              Cập nhật nội dung, hạn nộp và đối tượng nhận bài tập trước khi
              giao.
            </DialogDescription>
          </DialogHeader>

          {error && (
            <Alert variant="destructive">
              <AlertCircle aria-hidden className="size-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {/* Title */}
          <div className="space-y-1.5">
            <Label
              htmlFor="edit-assignment-title"
              className="text-sm font-semibold"
            >
              Tiêu đề bài tập <span className="text-destructive">*</span>
            </Label>
            <Input
              id="edit-assignment-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={submitting}
              maxLength={160}
              required
            />
          </div>

          {/* Topic & Target CEFR */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label
                htmlFor="edit-assignment-topic"
                className="text-sm font-semibold"
              >
                Chủ đề từ vựng <span className="text-destructive">*</span>
              </Label>
              <select
                id="edit-assignment-topic"
                aria-label="Chủ đề từ vựng"
                value={selectedTopicId}
                onChange={handleTopicChange}
                disabled={submitting || loadingDependencies}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                required
              >
                {topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.level.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-sm font-semibold">
                Trình độ CEFR mục tiêu
              </Label>
              <div className="flex h-9 items-center gap-2 rounded-md border border-border bg-muted/30 px-3 text-sm font-medium text-foreground">
                <GraduationCap aria-hidden className="size-4 text-primary" />
                <span>Trình độ {targetCefrLevel}</span>
              </div>
            </div>
          </div>

          {/* Instructions */}
          <div className="space-y-1.5">
            <Label
              htmlFor="edit-assignment-instructions"
              className="text-sm font-semibold"
            >
              Hướng dẫn làm bài
            </Label>
            <Textarea
              id="edit-assignment-instructions"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              disabled={submitting}
              rows={3}
              maxLength={2000}
            />
          </div>

          {/* Due date, Max runs, Pass percentage */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label
                htmlFor="edit-assignment-due-at"
                className="text-sm font-semibold"
              >
                Hạn nộp bài
              </Label>
              <Input
                id="edit-assignment-due-at"
                type="datetime-local"
                value={dueDateLocal}
                onChange={(e) => setDueDateLocal(e.target.value)}
                disabled={submitting}
                className="text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="edit-assignment-max-runs"
                className="text-sm font-semibold"
              >
                Lượt làm tối đa
              </Label>
              <select
                id="edit-assignment-max-runs"
                aria-label="Lượt làm tối đa"
                value={maxRuns}
                onChange={(e) => setMaxRuns(Number(e.target.value))}
                disabled={submitting}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {[1, 2, 3, 4, 5].map((num) => (
                  <option key={num} value={num}>
                    {num} lượt
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="edit-assignment-pass-percent"
                className="text-sm font-semibold"
              >
                Điểm đạt (%)
              </Label>
              <Input
                id="edit-assignment-pass-percent"
                type="number"
                min={0}
                max={100}
                value={passPercent}
                onChange={(e) => setPassPercent(e.target.value)}
                disabled={submitting}
              />
            </div>
          </div>

          {/* Target Classrooms */}
          <div className="space-y-2 pt-2 border-t border-border/60">
            <Label className="text-sm font-semibold flex items-center gap-1.5">
              <Users aria-hidden className="size-4 text-primary" />
              Lớp học được giao ({selectedClassroomIds.length} lớp)
            </Label>
            <div className="flex flex-wrap gap-2 pt-1 max-h-36 overflow-y-auto p-1">
              {classrooms.map((cls) => {
                const selected = selectedClassroomIds.includes(cls.id);
                return (
                  <button
                    key={cls.id}
                    type="button"
                    onClick={() => toggleClassroom(cls.id)}
                    disabled={submitting}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
                      selected
                        ? 'border-primary bg-primary/10 text-primary font-semibold'
                        : 'border-border bg-background text-text-muted hover:border-border/80 hover:text-foreground'
                    }`}
                  >
                    {selected && <Check aria-hidden className="size-3.5" />}
                    <span>{cls.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Direct Students */}
          {students.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-border/60">
              <Label className="text-sm font-semibold flex items-center gap-1.5">
                <Users aria-hidden className="size-4 text-primary" />
                Học viên chỉ định thêm ({selectedStudentIds.length} học viên)
              </Label>
              <div className="flex flex-wrap gap-2 pt-1 max-h-36 overflow-y-auto p-1">
                {students.map((stu) => {
                  const selected = selectedStudentIds.includes(stu.id);
                  return (
                    <button
                      key={stu.id}
                      type="button"
                      onClick={() => toggleStudent(stu.id)}
                      disabled={submitting}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-all ${
                        selected
                          ? 'border-primary bg-primary/10 text-primary font-semibold'
                          : 'border-border bg-background text-text-muted hover:border-border/80 hover:text-foreground'
                      }`}
                    >
                      {selected && <Check aria-hidden className="size-3" />}
                      <span>{stu.displayName}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <DialogFooter className="pt-3 border-t border-border/60">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Hủy
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Đang lưu…' : 'Lưu thay đổi'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
