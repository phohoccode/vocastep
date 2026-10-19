'use client';

import { Card } from '@/components/ui/card';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import { useState } from 'react';
import { inputClass, secondaryButton } from '@/components/ui';
import type { LearningAttempt, LearningQuestion } from '@/lib/types';
import { ActivityAudio, ActivityImage } from './activity-media';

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
    <section aria-label="Ghép cặp" className="space-y-5">
      <p id="matching-help" className="text-text-muted">
        Chọn một câu, rồi chọn đáp án để ghép. Dùng Tab và Enter hoặc chạm; trên
        máy tính, bạn cũng có thể kéo nút câu vào lựa chọn. Chọn lại câu để bỏ
        ghép trước khi lưu; các cặp đã lưu được giữ nguyên.
      </p>
      <div aria-label="Chọn câu để ghép" className="flex flex-wrap gap-2">
        {attempt.questions.map((q) => (
          <Button
            key={q.id}
            type="button"
            className={secondaryButton}
            disabled={disabled}
            aria-pressed={selectedId === q.id}
            draggable={!disabled && !saved.has(q.id)}
            onDragStart={(event) => {
              if (disabled || saved.has(q.id)) {
                event.preventDefault();
                return;
              }
              event.dataTransfer.setData('text/plain', q.id);
              event.dataTransfer.effectAllowed = 'move';
              setSelectedId(q.id);
            }}
            onClick={() => setSelectedId(q.id)}
          >
            Câu {q.ordinal}
            {q.prompt.word ? ` · ${q.prompt.word}` : ''} ·{' '}
            {saved.has(q.id) ? 'Đã lưu' : draft[q.id] ? 'Đã ghép' : 'Chưa ghép'}
          </Button>
        ))}
      </div>
      <p role="status" className="text-sm text-text-muted">
        Đã ghép {matched}/{attempt.questions.length} câu.{' '}
        {selected
          ? `Đang chọn cho câu ${selected.ordinal}.`
          : 'Chọn một câu để bắt đầu.'}
      </p>
      <div
        className="grid items-start gap-6 sm:grid-cols-2"
        aria-describedby="matching-help"
      >
        <Card asChild>
          <div className="space-y-4 rounded-panel border border-border bg-surface p-5">
            <h3 className="text-lg font-bold">1. Câu cần ghép</h3>
            {selected ? (
              <>
                <p className="font-semibold">Câu {selected.ordinal}</p>
                {selected.prompt.word && (
                  <p lang="en" className="break-words text-2xl font-bold">
                    {selected.prompt.word}
                  </p>
                )}
                {selected.prompt.audio && (
                  <ActivityAudio
                    key={selected.id}
                    url={selected.prompt.audio.url}
                    ordinal={selected.ordinal}
                  />
                )}
                {draft[selected.id] && (
                  <p className="text-sm text-text-muted">
                    Đã ghép với lựa chọn{' '}
                    {options.findIndex((o) => o.id === draft[selected.id]) + 1}
                    {saved.has(selected.id) ? ' · Đã lưu' : ''}
                  </p>
                )}
                {draft[selected.id] && !saved.has(selected.id) && (
                  <Button
                    variant="outline"
                    type="button"
                    className={secondaryButton}
                    disabled={disabled}
                    onClick={() => onChange(selected.id, '')}
                  >
                    Bỏ ghép câu {selected.ordinal}
                  </Button>
                )}
              </>
            ) : (
              <p>Chọn một câu ở phía trên để xem từ hoặc nghe âm thanh.</p>
            )}
          </div>
        </Card>
        <div className="space-y-3">
          <h3 className="text-lg font-bold">2. Chọn đáp án</h3>
          <div className="grid grid-cols-2 gap-3">
            {options.map((option, index) => {
              const owner = attempt.questions.find(
                (q) => draft[q.id] === option.id,
              );
              const unavailable = !!owner && owner.id !== selectedId;
              return (
                <Button
                  key={option.id}
                  variant="outline"
                  type="button"
                  className={`block h-auto min-h-11 min-w-0 space-y-2 rounded-panel border p-3 text-left disabled:opacity-60 ${selected && draft[selected.id] === option.id ? 'border-primary bg-primary-soft' : 'border-border bg-surface'}`}
                  aria-pressed={!!selected && draft[selected.id] === option.id}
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
                  <span className="block text-sm font-medium">
                    Lựa chọn {index + 1}
                    {owner ? ` · Đã ghép câu ${owner.ordinal}` : ''}
                  </span>
                  {option.word && (
                    <span
                      lang="en"
                      className="block break-words text-lg font-bold"
                    >
                      {option.word}
                    </span>
                  )}
                  {option.image && (
                    <ActivityImage key={option.id} image={option.image} />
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
        className="space-y-4 rounded-panel border border-border bg-surface p-5"
        disabled={disabled}
      >
        <legend className="px-2 font-bold">
          Câu {question.ordinal}
          {locked ? ' · Đã lưu' : ''}
        </legend>
        {fill && question.prompt.image && (
          <ActivityImage image={question.prompt.image} />
        )}
        {fill && (
          <p
            className="break-all text-center font-mono text-xl tracking-widest"
            aria-label={`Mẫu từ: ${question.prompt.mask}`}
          >
            {question.prompt.mask}
          </p>
        )}
        {/* Audio stays outside disabled text controls so saved questions can be replayed. */}
        {!fill && question.prompt.audio && (
          <ActivityAudio
            url={question.prompt.audio.url}
            ordinal={question.ordinal}
          />
        )}
        <Label className="block space-y-2" htmlFor={`answer-${question.id}`}>
          <span>Đáp án câu {question.ordinal}</span>
          <Input
            id={`answer-${question.id}`}
            className={inputClass}
            type="text"
            value={value}
            maxLength={255}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            disabled={locked}
            lang="en"
            onChange={(event) => onChange(event.target.value)}
            aria-describedby={`hint-${question.id}`}
          />
        </Label>
        <p id={`hint-${question.id}`} className="text-sm text-text-muted">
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
