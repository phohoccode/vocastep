'use client';

import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { api, ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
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
import { NativeSelect } from '@/components/ui/native-select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  AlertCircle,
  Check,
  ClipboardList,
  GraduationCap,
  RotateCcw,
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
  const [targetCefrLevel, setTargetCefrLevel] = useState<CefrCode | null>(null);
  const [dueDateLocal, setDueDateLocal] = useState('');
  const [maxRuns, setMaxRuns] = useState<number>(1);
  const [passPercent, setPassPercent] = useState<string>('');
  const [selectedClassroomIds, setSelectedClassroomIds] = useState<string[]>(
    [],
  );
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);

  // Topic async dependencies
  const [topics, setTopics] = useState<Topic[]>([]);
  const [loadingTopics, setLoadingTopics] = useState(false);
  const [topicError, setTopicError] = useState<string | null>(null);

  // Classroom & Student async dependencies
  const [classrooms, setClassrooms] = useState<ClassroomTeacherView[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [loadingClassrooms, setLoadingClassrooms] = useState(false);
  const [classroomError, setClassroomError] = useState<string | null>(null);

  // Submission state
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load published topics from catalogue without implicit A1 filter
  const loadTopics = useCallback(async () => {
    setLoadingTopics(true);
    setTopicError(null);
    try {
      const res = await api.allTopics();
      setTopics(res.data);
    } catch (err) {
      if (err instanceof ApiClientError) {
        if (err.status === 400) {
          setTopicError('Yêu cầu danh mục chủ đề không hợp lệ.');
        } else if (err.status === 403) {
          setTopicError('Tài khoản không có quyền truy cập danh mục chủ đề.');
        } else {
          setTopicError(err.message || 'Không thể tải danh sách chủ đề.');
        }
      } else {
        setTopicError('Lỗi kết nối khi tải danh mục chủ đề từ máy chủ.');
      }
      setTopics([]);
    } finally {
      setLoadingTopics(false);
    }
  }, []);

  // Load active teacher classrooms & rosters
  const loadClassrooms = useCallback(async () => {
    if (!session) return;
    setLoadingClassrooms(true);
    setClassroomError(null);
    try {
      const classroomsRes = await session.authenticated((token) =>
        api.teacherClassrooms(token, {
          status: 'ACTIVE',
          page: 1,
          limit: 50,
        }),
      );
      setClassrooms(classroomsRes.data);

      // Fetch students from active classrooms
      const studentMap = new Map<string, StudentOption>();
      for (const cls of classroomsRes.data) {
        try {
          const rosterRes = await session.authenticated((token) =>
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
      setStudents(Array.from(studentMap.values()));
    } catch (err) {
      if (err instanceof ApiClientError) {
        setClassroomError(err.message || 'Không thể tải danh sách lớp học.');
      } else {
        setClassroomError('Lỗi kết nối khi tải danh sách lớp học.');
      }
    } finally {
      setLoadingClassrooms(false);
    }
  }, [session]);

  // Initial load when dialog opens
  useEffect(() => {
    if (!open || !session) return;
    void loadTopics();
    void loadClassrooms();
  }, [open, session, loadTopics, loadClassrooms]);

  function handleTopicChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const topicId = e.target.value;
    setSelectedTopicId(topicId);
    if (!topicId) {
      setTargetCefrLevel(null);
      return;
    }
    const found = topics.find((t) => t.id === topicId);
    if (found?.level?.code) {
      setTargetCefrLevel(found.level.code);
    } else {
      setTargetCefrLevel(null);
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
    setSelectedTopicId('');
    setTargetCefrLevel(null);
    setDueDateLocal('');
    setMaxRuns(1);
    setPassPercent('');
    setSelectedClassroomIds([]);
    setSelectedStudentIds([]);
    setError(null);
    setTopicError(null);
    setClassroomError(null);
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

    if (!selectedTopicId || !targetCefrLevel) {
      setError('Vui lòng chọn một chủ đề từ vựng hợp lệ.');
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

  const selectedTopic = topics.find((t) => t.id === selectedTopicId) ?? null;
  const loadingDependencies = loadingTopics || loadingClassrooms;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!submitting) {
          if (!next) {
            resetForm();
          }
          onOpenChange(next);
        }
      }}
    >
      <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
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
              placeholder="VD: Ôn tập từ vựng chủ đề Thực phẩm"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={submitting}
              maxLength={160}
              required
            />
          </div>

          {/* Topic & Target CEFR */}
          <div className="grid gap-4 sm:grid-cols-2">
            {/* Column 1: Topic */}
            <div className="space-y-1.5">
              <div className="flex h-5 items-center justify-between">
                <Label
                  htmlFor="assignment-topic"
                  className="text-sm font-semibold"
                >
                  Chủ đề từ vựng <span className="text-destructive">*</span>
                </Label>
                {topics.length > 0 && (
                  <span className="text-[11px] text-text-muted">
                    ({topics.length} chủ đề)
                  </span>
                )}
              </div>

              <NativeSelect
                id="assignment-topic"
                aria-label="Chủ đề từ vựng"
                value={selectedTopicId}
                onChange={handleTopicChange}
                disabled={
                  submitting ||
                  loadingTopics ||
                  (topics.length === 0 && !topicError)
                }
                required
                className="h-11 min-h-11 w-full"
              >
                {loadingTopics ? (
                  <option value="">Đang tải danh sách chủ đề…</option>
                ) : topicError ? (
                  <option value="">Lỗi tải danh mục chủ đề</option>
                ) : topics.length === 0 ? (
                  <option value="">Chưa có chủ đề nào được xuất bản</option>
                ) : (
                  <>
                    <option value="">
                      -- Chọn chủ đề từ vựng ({topics.length} chủ đề) --
                    </option>
                    {topics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title} ({t.level.code})
                      </option>
                    ))}
                  </>
                )}
              </NativeSelect>

              {topicError ? (
                <div className="flex items-center justify-between rounded-md border border-destructive/30 bg-destructive/10 px-2 py-1 text-[11px] text-destructive">
                  <span className="truncate">{topicError}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void loadTopics()}
                    className="h-5 px-1.5 text-[11px] gap-1 hover:bg-destructive/20 text-destructive"
                  >
                    <RotateCcw className="size-3" />
                    <span>Thử lại</span>
                  </Button>
                </div>
              ) : (
                <p className="text-[11px] text-text-muted truncate">
                  Chọn 1 chủ đề từ danh mục để tạo bài tập.
                </p>
              )}
            </div>

            {/* Column 2: Target CEFR */}
            <div className="space-y-1.5">
              <div className="flex h-5 items-center justify-between">
                <Label
                  htmlFor="assignment-cefr-display"
                  className="text-sm font-semibold"
                >
                  Trình độ CEFR mục tiêu
                </Label>
                <span className="text-[11px] text-text-muted">
                  {targetCefrLevel ? 'Đã liên kết' : 'Tự động xác định'}
                </span>
              </div>

              <div
                id="assignment-cefr-display"
                className={cn(
                  'flex h-11 min-h-11 w-full items-center justify-between rounded-control border px-3 text-sm font-medium transition-colors',
                  targetCefrLevel
                    ? 'border-primary/40 bg-primary/5 text-foreground'
                    : 'border-dashed border-border/80 bg-muted/20 text-text-muted',
                )}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <GraduationCap
                    aria-hidden
                    className={cn(
                      'size-4 shrink-0',
                      targetCefrLevel ? 'text-primary' : 'text-text-muted',
                    )}
                  />
                  {targetCefrLevel && selectedTopic ? (
                    <div className="flex items-center gap-1.5 truncate">
                      <span className="font-semibold text-foreground">
                        Trình độ {targetCefrLevel}
                      </span>
                      <span className="text-xs text-text-muted truncate">
                        (Theo chủ đề: {selectedTopic.title})
                      </span>
                    </div>
                  ) : (
                    <span className="text-xs text-text-muted">
                      Chọn chủ đề để xác định trình độ
                    </span>
                  )}
                </div>

                {targetCefrLevel && (
                  <span className="shrink-0 rounded-md bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                    {targetCefrLevel}
                  </span>
                )}
              </div>

              <p className="text-[11px] text-text-muted truncate">
                {targetCefrLevel && selectedTopic
                  ? `Tự động áp dụng theo trình độ của "${selectedTopic.title}".`
                  : 'Trình độ CEFR sẽ tự động cập nhật khi bạn chọn chủ đề.'}
              </p>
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
              <NativeSelect
                id="assignment-max-runs"
                aria-label="Lượt làm tối đa"
                value={maxRuns}
                onChange={(e) => setMaxRuns(Number(e.target.value))}
                disabled={submitting}
              >
                {[1, 2, 3, 4, 5].map((num) => (
                  <option key={num} value={num}>
                    {num} lượt
                  </option>
                ))}
              </NativeSelect>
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
            {classroomError ? (
              <div className="flex items-center justify-between rounded-lg border border-destructive/30 bg-destructive/10 p-2 text-xs text-destructive">
                <span>{classroomError}</span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void loadClassrooms()}
                  className="h-6 px-2 text-[11px] gap-1"
                >
                  <RotateCcw className="size-3" />
                  <span>Thử lại</span>
                </Button>
              </div>
            ) : classrooms.length === 0 ? (
              <p className="text-xs text-text-muted italic">
                {loadingClassrooms
                  ? 'Đang tải danh sách lớp học…'
                  : 'Bạn chưa có lớp học nào đang hoạt động.'}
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
