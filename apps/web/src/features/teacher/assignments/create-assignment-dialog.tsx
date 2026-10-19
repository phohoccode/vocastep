'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { api, ApiClientError } from '@/lib/api-client';
import type {
  CefrCode,
  ClassroomTeacherView,
  CreateAssignmentInput,
  TeacherAssignmentView,
  Topic,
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
import {
  AlertCircle,
  Check,
  ClipboardList,
  GraduationCap,
  Users,
} from 'lucide-react';

interface CreateAssignmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (assignment: TeacherAssignmentView) => void;
}

interface StudentOption {
  id: string;
  displayName: string;
  classroomName: string;
}

export function CreateAssignmentDialog({
  open,
  onOpenChange,
  onSuccess,
}: CreateAssignmentDialogProps) {
  const { session } = useAuth();

  // Form fields
  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [selectedTopicId, setSelectedTopicId] = useState('');
  const [targetCefrLevel, setTargetCefrLevel] = useState<CefrCode>('A1');
  const [dueDateLocal, setDueDateLocal] = useState('');
  const [maxRuns, setMaxRuns] = useState<number>(1);
  const [passPercent, setPassPercent] = useState<string>('');
  const [selectedClassroomIds, setSelectedClassroomIds] = useState<string[]>(
    [],
  );
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);

  // Async dependencies
  const [topics, setTopics] = useState<Topic[]>([]);
  const [classrooms, setClassrooms] = useState<ClassroomTeacherView[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [loadingDependencies, setLoadingDependencies] = useState(false);

  // Submission state
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load real topics and teacher classrooms when dialog opens
  useEffect(() => {
    if (!open || !session) return;

    let active = true;

    async function loadData() {
      try {
        const [topicsRes, classroomsRes] = await Promise.all([
          api.topics(targetCefrLevel, 1, 50),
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

        // Pre-select first topic if available
        if (topicsRes.data.length > 0 && !selectedTopicId) {
          setSelectedTopicId(topicsRes.data[0].id);
          setTargetCefrLevel(topicsRes.data[0].level.code);
        }

        // Fetch students from all active classrooms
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
            // Ignore individual roster errors to allow partial progress
          }
        }

        if (active) {
          setStudents(Array.from(studentMap.values()));
        }
      } catch (err) {
        if (active) {
          if (err instanceof ApiClientError) {
            setError(
              err.message || 'Không thể tải danh sách lớp học và chủ đề.',
            );
          } else {
            setError('Lỗi kết nối khi tải danh sách chủ đề và lớp học.');
          }
        }
      } finally {
        if (active) setLoadingDependencies(false);
      }
    }

    void loadData();

    return () => {
      active = false;
    };
  }, [open, session, selectedTopicId, targetCefrLevel]);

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

  function resetForm() {
    setTitle('');
    setInstructions('');
    setDueDateLocal('');
    setMaxRuns(1);
    setPassPercent('');
    setSelectedClassroomIds([]);
    setSelectedStudentIds([]);
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!session || submitting) return;

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Vui lòng nhập tiêu đề bài tập.');
      return;
    }

    if (trimmedTitle.length > 160) {
      setError('Tiêu đề bài tập không được vượt quá 160 ký tự.');
      return;
    }

    if (!selectedTopicId) {
      setError('Vui lòng chọn một chủ đề từ vựng.');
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

    const runs = Number(maxRuns);
    if (isNaN(runs) || runs < 1 || runs > 5) {
      setError('Số lượt làm bài tối đa phải từ 1 đến 5 lượt.');
      return;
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

    const payload: CreateAssignmentInput = {
      title: trimmedTitle,
      instructions: instructions.trim() ? instructions.trim() : null,
      topicId: selectedTopicId,
      targetCefrLevel,
      dueAt: isoDueDate,
      maxRuns: runs,
      passPercent: parsedPassPercent,
      classroomIds: selectedClassroomIds,
      studentIds: selectedStudentIds,
    };

    setSubmitting(true);
    setError(null);

    try {
      const res = await session.authenticated(async (token) =>
        api.createAssignment(token, payload),
      );
      resetForm();
      onOpenChange(false);
      onSuccess(res.data);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message || 'Không thể tạo bài tập mới. Vui lòng thử lại.');
      } else {
        setError('Đã xảy ra lỗi kết nối khi tạo bài tập.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!submitting) {
          if (next) {
            setLoadingDependencies(true);
            setError(null);
          } else {
            resetForm();
          }
          onOpenChange(next);
        }
      }}
    >
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <form onSubmit={handleSubmit} className="space-y-5">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold">
              <span className="flex size-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <ClipboardList aria-hidden className="size-4" />
              </span>
              Tạo bài tập mới
            </DialogTitle>
            <DialogDescription className="text-sm text-text-muted">
              Giao bài tập từ vựng cho toàn bộ lớp học hoặc chỉ định học viên cụ
              thể.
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
            <Label htmlFor="assignment-title" className="text-sm font-semibold">
              Tiêu đề bài tập <span className="text-destructive">*</span>
            </Label>
            <Input
              id="assignment-title"
              placeholder="VD: Ôn tập từ vựng chủ đề Thực phẩm A1"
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
                htmlFor="assignment-topic"
                className="text-sm font-semibold"
              >
                Chủ đề từ vựng <span className="text-destructive">*</span>
              </Label>
              <select
                id="assignment-topic"
                aria-label="Chủ đề từ vựng"
                value={selectedTopicId}
                onChange={handleTopicChange}
                disabled={
                  submitting || loadingDependencies || topics.length === 0
                }
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-2xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                required
              >
                {topics.length === 0 ? (
                  <option value="">Đang tải danh sách chủ đề…</option>
                ) : (
                  topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({t.level.code})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-sm font-semibold">
                Trình độ CEFR mục tiêu
              </Label>
              <div className="flex h-9 items-center gap-2 rounded-md border border-border bg-muted/30 px-3 text-sm font-medium text-foreground">
                <GraduationCap aria-hidden className="size-4 text-primary" />
                <span>Trình độ {targetCefrLevel}</span>
                <span className="text-xs text-text-muted">
                  (Theo chủ đề đã chọn)
                </span>
              </div>
            </div>
          </div>

          {/* Instructions */}
          <div className="space-y-1.5">
            <Label
              htmlFor="assignment-instructions"
              className="text-sm font-semibold"
            >
              Hướng dẫn làm bài
            </Label>
            <Textarea
              id="assignment-instructions"
              placeholder="Ghi chú thêm cho học viên (VD: Hãy hoàn thành cả 5 hoạt động học trước thứ Sáu)"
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
                htmlFor="assignment-due-at"
                className="text-sm font-semibold"
              >
                Hạn nộp bài
              </Label>
              <Input
                id="assignment-due-at"
                type="datetime-local"
                value={dueDateLocal}
                onChange={(e) => setDueDateLocal(e.target.value)}
                disabled={submitting}
                className="text-xs"
              />
              <p className="text-[11px] text-text-muted">
                Để trống nếu không có hạn.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="assignment-max-runs"
                className="text-sm font-semibold"
              >
                Lượt làm tối đa
              </Label>
              <select
                id="assignment-max-runs"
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
              <p className="text-[11px] text-text-muted">
                Từ 1 đến 5 lượt làm lại.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="assignment-pass-percent"
                className="text-sm font-semibold"
              >
                Điểm đạt (%)
              </Label>
              <Input
                id="assignment-pass-percent"
                type="number"
                min={0}
                max={100}
                placeholder="VD: 80"
                value={passPercent}
                onChange={(e) => setPassPercent(e.target.value)}
                disabled={submitting}
              />
              <p className="text-[11px] text-text-muted">
                Để trống nếu không đặt điểm đạt.
              </p>
            </div>
          </div>

          {/* Target Classrooms Selection */}
          <div className="space-y-2 pt-2 border-t border-border/60">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-semibold flex items-center gap-1.5">
                <Users aria-hidden className="size-4 text-primary" />
                Giao cho Lớp học ({selectedClassroomIds.length} lớp đã chọn)
              </Label>
            </div>
            {classrooms.length === 0 ? (
              <p className="text-xs text-text-muted italic">
                Bạn chưa có lớp học nào đang hoạt động.
              </p>
            ) : (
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
                      <span className="text-[10px] text-text-muted">
                        ({cls._count.memberships} hs)
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Direct Students Selection */}
          {students.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-border/60">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-semibold flex items-center gap-1.5">
                  <Users aria-hidden className="size-4 text-primary" />
                  Giao thêm cho học viên cụ thể ({selectedStudentIds.length} học
                  viên)
                </Label>
              </div>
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
                      <span className="text-[10px] text-text-muted">
                        ({stu.classroomName})
                      </span>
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
            <Button type="submit" disabled={submitting || loadingDependencies}>
              {submitting ? 'Đang tạo bài tập…' : 'Tạo bài tập (Lưu bản nháp)'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
