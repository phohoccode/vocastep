'use client';

import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import { useState } from 'react';
import { inputClass, secondaryButton } from '@/components/ui';
import type { LearningAttempt, LearningQuestion } from '@/lib/types';
import { ActivityAudio, ActivityImage } from './activity-media';
import { Check, CheckCircle2, X, HelpCircle } from 'lucide-react';

interface ActivityProps {
  attempt: LearningAttempt;
  draft: Record<string, string>;
  disabled: boolean;
  onChange: (questionId: string, response: string) => void;
}

/** Native buttons remain the complete tap/keyboard alternative to desktop dragging. */
function MatchingActivity({
  attempt,
  draft,
  disabled,
  onChange,
}: ActivityProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = attempt.questions.find((q) => q.id === selectedId);
  const options =
    selected?.prompt.options ?? attempt.questions[0]?.prompt.options ?? [];
  const saved = new Set(
    attempt.questions.filter((q) => q.responses.length).map((q) => q.id),
  );
  const matched = attempt.questions.filter((q) => !!draft[q.id]).length;

  return (
    <section aria-label="Ghép cặp" className="space-y-6">
      <div className="rounded-2xl border border-primary/20 bg-primary-soft/40 p-4 text-sm text-text-muted">
        <p
          id="matching-help"
          className="flex items-start gap-2.5 leading-relaxed"
        >
          <HelpCircle
            aria-hidden
            className="mt-0.5 size-4 text-primary shrink-0"
          />
          <span>
            Chọn một câu, rồi chọn đáp án để ghép. Dùng Tab và Enter hoặc chạm;
            trên máy tính, bạn cũng có thể kéo nút câu vào lựa chọn. Chọn lại
            câu để bỏ ghép trước khi lưu; các cặp đã lưu được giữ nguyên.
          </span>
        </p>
      </div>

      {/* Question Selector Ribbon */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-wider text-text-muted">
            1. Chọn câu hỏi
          </span>
          <p role="status" className="text-xs font-medium text-text-muted">
            Đã ghép{' '}
            <strong className="text-primary font-bold">{matched}</strong>/
            {attempt.questions.length} câu.{' '}
            {selected
              ? `Đang chọn cho câu ${selected.ordinal}.`
              : 'Chọn một câu để bắt đầu.'}
          </p>
        </div>

        <div aria-label="Chọn câu để ghép" className="flex flex-wrap gap-2.5">
          {attempt.questions.map((q) => {
            const isSelected = selectedId === q.id;
            const isSaved = saved.has(q.id);
            const isMatched = !!draft[q.id];

            return (
              <Button
                key={q.id}
                type="button"
                className={`${secondaryButton} gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all duration-200 ${
                  isSelected
                    ? 'border-primary ring-2 ring-primary/25 bg-primary-soft text-primary shadow-xs'
                    : isSaved
                      ? 'border-success/40 bg-success/10 text-success'
                      : isMatched
                        ? 'border-primary/40 bg-primary-soft/50 text-foreground'
                        : 'border-border/80 bg-surface hover:border-primary/40'
                }`}
                disabled={disabled}
                aria-pressed={isSelected}
                draggable={!disabled && !isSaved}
                onDragStart={(event) => {
                  if (disabled || isSaved) {
                    event.preventDefault();
                    return;
                  }
                  event.dataTransfer.setData('text/plain', q.id);
                  event.dataTransfer.effectAllowed = 'move';
                  setSelectedId(q.id);
                }}
                onClick={() => setSelectedId(q.id)}
              >
                <span>
                  Câu {q.ordinal}
                  {q.prompt.word ? ` · ${q.prompt.word}` : ''} ·{' '}
                  {isSaved ? 'Đã lưu' : isMatched ? 'Đã ghép' : 'Chưa ghép'}
                </span>
                {isSaved && (
                  <CheckCircle2 aria-hidden className="size-3.5 text-success" />
                )}
              </Button>
            );
          })}
        </div>
      </div>

      {/* Matching Stage: Two columns */}
      <div
        className="grid items-start gap-6 sm:grid-cols-2"
        aria-describedby="matching-help"
      >
        {/* Left Column: Active Question Prompt */}
        <Card asChild>
          <div className="space-y-4 rounded-2xl border border-border/80 bg-surface p-6 shadow-xs">
            <div className="flex items-center justify-between border-b border-border/50 pb-3">
              <h3 className="text-base font-extrabold tracking-tight text-foreground">
                1. Câu cần ghép
              </h3>
              {selected && (
                <span className="rounded-lg bg-primary/10 px-2.5 py-0.5 text-xs font-bold text-primary">
                  Câu {selected.ordinal}
                </span>
              )}
            </div>

            {selected ? (
              <div className="space-y-4 pt-1">
                <p className="font-semibold text-text-muted text-sm">
                  Câu {selected.ordinal}
                </p>

                {selected.prompt.word && (
                  <div className="rounded-2xl border border-border/60 bg-muted/30 p-6 text-center">
                    <p
                      lang="en"
                      className="break-words text-3xl font-extrabold tracking-tight text-foreground"
                    >
                      {selected.prompt.word}
                    </p>
                  </div>
                )}

                {selected.prompt.audio && (
                  <div className="rounded-2xl border border-border/60 bg-muted/30 p-4">
                    <ActivityAudio
                      key={selected.id}
                      url={selected.prompt.audio.url}
                      ordinal={selected.ordinal}
                    />
                  </div>
                )}

                {draft[selected.id] && (
                  <div className="rounded-xl border border-primary/20 bg-primary-soft/50 p-3.5 text-sm">
                    <p className="font-medium text-primary">
                      Đã ghép với lựa chọn{' '}
                      {options.findIndex((o) => o.id === draft[selected.id]) +
                        1}
                      {saved.has(selected.id) ? ' · Đã lưu' : ''}
                    </p>
                  </div>
                )}

                {draft[selected.id] && !saved.has(selected.id) && (
                  <Button
                    variant="outline"
                    type="button"
                    className={`${secondaryButton} gap-1.5 text-xs font-semibold text-error hover:bg-error/10 hover:border-error/30`}
                    disabled={disabled}
                    onClick={() => onChange(selected.id, '')}
                  >
                    <X aria-hidden className="size-3.5" />
                    Bỏ ghép câu {selected.ordinal}
                  </Button>
                )}
              </div>
            ) : (
              <div className="py-12 text-center text-text-muted">
                <p className="text-sm">
                  Chọn một câu ở phía trên để xem từ hoặc nghe âm thanh.
                </p>
              </div>
            )}
          </div>
        </Card>

        {/* Right Column: Option Cards Grid */}
        <div className="space-y-3">
          <div className="flex items-center justify-between border-b border-border/50 pb-3">
            <h3 className="text-base font-extrabold tracking-tight text-foreground">
              2. Chọn đáp án
            </h3>
            <span className="text-xs text-text-muted">
              {options.length} lựa chọn
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            {options.map((option, index) => {
              const owner = attempt.questions.find(
                (q) => draft[q.id] === option.id,
              );
              const unavailable = !!owner && owner.id !== selectedId;
              const isSelectedOption =
                !!selected && draft[selected.id] === option.id;

              return (
                <Button
                  key={option.id}
                  variant="outline"
                  type="button"
                  className={`group relative block h-auto min-h-12 min-w-0 space-y-2 rounded-2xl border p-4 text-left transition-all duration-200 disabled:opacity-50 ${
                    isSelectedOption
                      ? 'border-primary ring-2 ring-primary/20 bg-primary-soft/70 shadow-xs'
                      : unavailable
                        ? 'border-border/60 bg-muted/40 opacity-70'
                        : 'border-border/80 bg-surface hover:border-primary/50 hover:shadow-card hover:-translate-y-0.5'
                  }`}
                  aria-pressed={isSelectedOption}
                  disabled={
                    disabled ||
                    !selected ||
                    saved.has(selected.id) ||
                    unavailable
                  }
                  onDragOver={(event) => {
                    if (
                      !disabled &&
                      selected &&
                      !saved.has(selected.id) &&
                      !unavailable
                    ) {
                      event.preventDefault();
                      event.dataTransfer.dropEffect = 'move';
                    }
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    const id = event.dataTransfer.getData('text/plain');
                    const question = attempt.questions.find((q) => q.id === id);
                    if (
                      disabled ||
                      !question ||
                      saved.has(id) ||
                      (owner && owner.id !== id) ||
                      !question.prompt.options?.some((o) => o.id === option.id)
                    )
                      return;
                    onChange(id, option.id);
                    setSelectedId(null);
                  }}
                  onClick={() => {
                    if (selected) {
                      onChange(selected.id, option.id);
                      setSelectedId(null);
                    }
                  }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-block rounded-md bg-muted px-2 py-0.5 text-xs font-bold text-text-muted">
                      Lựa chọn {index + 1}
                      {owner ? ` · Đã ghép câu ${owner.ordinal}` : ''}
                    </span>
                    {isSelectedOption && (
                      <span className="flex size-5 items-center justify-center rounded-full bg-primary text-white">
                        <Check aria-hidden className="size-3" />
                      </span>
                    )}
                  </div>

                  {option.word && (
                    <span
                      lang="en"
                      className="block break-words text-lg font-bold text-foreground group-hover:text-primary transition-colors"
                    >
                      {option.word}
                    </span>
                  )}
                  {option.image && (
                    <div className="mt-1">
                      <ActivityImage key={option.id} image={option.image} />
                    </div>
                  )}
                </Button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

export function AudioToWord(props: ActivityProps) {
  return <MatchingActivity {...props} />;
}
export function WordToImage(props: ActivityProps) {
  return <MatchingActivity {...props} />;
}
export function AudioToImage(props: ActivityProps) {
  return <MatchingActivity {...props} />;
}

function TextQuestion({
  question,
  value,
  disabled,
  onChange,
  fill,
}: {
  question: LearningQuestion;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
  fill: boolean;
}) {
  const locked = question.responses.length > 0;
  return (
    <Card asChild>
      <fieldset
        className="space-y-4 rounded-2xl border border-border/80 bg-surface p-6 shadow-xs"
        disabled={disabled}
      >
        <legend className="px-3 text-sm font-bold text-primary flex items-center gap-1.5 rounded-lg bg-primary-soft/60 py-1 border border-primary/20">
          <span>Câu {question.ordinal}</span>
          {locked && (
            <span className="text-success font-semibold">· Đã lưu</span>
          )}
        </legend>

        {fill && question.prompt.image && (
          <div className="overflow-hidden rounded-xl">
            <ActivityImage image={question.prompt.image} />
          </div>
        )}

        {fill && (
          <div className="rounded-xl border border-border/60 bg-muted/40 p-4">
            <p
              className="break-all text-center font-mono text-2xl font-bold tracking-widest text-foreground"
              aria-label={`Mẫu từ: ${question.prompt.mask}`}
            >
              {question.prompt.mask}
            </p>
          </div>
        )}

        {/* Audio stays outside disabled text controls so saved questions can be replayed. */}
        {!fill && question.prompt.audio && (
          <div className="rounded-xl border border-border/60 bg-muted/30 p-3">
            <ActivityAudio
              url={question.prompt.audio.url}
              ordinal={question.ordinal}
            />
          </div>
        )}

        <Label
          className="block space-y-2 text-sm font-semibold text-foreground"
          htmlFor={`answer-${question.id}`}
        >
          <span>Đáp án câu {question.ordinal}</span>
          <Input
            id={`answer-${question.id}`}
            className={`${inputClass} text-base font-medium`}
            type="text"
            value={value}
            maxLength={255}
            placeholder={fill ? 'Nhập cả từ đầy đủ…' : 'Gõ từ bạn nghe được…'}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            disabled={locked}
            lang="en"
            onChange={(event) => onChange(event.target.value)}
            aria-describedby={`hint-${question.id}`}
          />
        </Label>

        <p
          id={`hint-${question.id}`}
          className="text-xs text-text-muted leading-relaxed"
        >
          {fill
            ? 'Nhập cả từ hoặc cụm từ theo mẫu, không chỉ những chữ còn thiếu.'
            : 'Nhập toàn bộ từ hoặc cụm từ bạn nghe được.'}
        </p>
      </fieldset>
    </Card>
  );
}

export function FillIn(props: ActivityProps) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      {props.attempt.questions.map((q) => (
        <TextQuestion
          key={q.id}
          question={q}
          value={props.draft[q.id] ?? ''}
          disabled={props.disabled}
          onChange={(v) => props.onChange(q.id, v)}
          fill
        />
      ))}
    </div>
  );
}

export function Dictation(props: ActivityProps) {
  return (
    <div className="space-y-5">
      {props.attempt.questions.map((q) => (
        <TextQuestion
          key={q.id}
          question={q}
          value={props.draft[q.id] ?? ''}
          disabled={props.disabled}
          onChange={(v) => props.onChange(q.id, v)}
          fill={false}
        />
      ))}
    </div>
  );
}

export function ActivityInteraction(props: ActivityProps) {
  switch (props.attempt.activityType) {
    case 'AUDIO_TO_WORD':
      return <AudioToWord {...props} />;
    case 'WORD_TO_IMAGE':
      return <WordToImage {...props} />;
    case 'AUDIO_TO_IMAGE':
      return <AudioToImage {...props} />;
    case 'FILL_IN':
      return <FillIn {...props} />;
    case 'DICTATION':
      return <Dictation {...props} />;
  }
}
