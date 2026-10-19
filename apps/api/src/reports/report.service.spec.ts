import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import {
  assignmentMetrics,
  attendanceMetrics,
  learningMetrics,
} from './report.service';
import { ReportLearningQueryDto, reportWindow } from './report.dto';

describe('Teacher report UTC/filter and metric projections', () => {
  it('treats date-only to as inclusive UTC day and timestamp to as exclusive', () => {
    const w = reportWindow({ from: '2026-01-01', to: '2026-01-02' });
    expect(w.from.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(w.to.toISOString()).toBe('2026-01-03T00:00:00.000Z');
    expect(
      reportWindow({
        from: '2026-01-01',
        to: '2026-01-02T00:00:00Z',
      }).to.toISOString(),
    ).toBe('2026-01-02T00:00:00.000Z');
  });
  it('derives a deterministic thirty-day default and one-sided windows', () => {
    const now = new Date('2026-02-01T12:00:00Z');
    expect(reportWindow({}, now).to).toEqual(now);
    expect(reportWindow({}, now).from.toISOString()).toBe(
      '2026-01-02T12:00:00.000Z',
    );
    expect(reportWindow({ from: '2026-01-01' }).to.toISOString()).toBe(
      '2026-01-31T00:00:00.000Z',
    );
    expect(reportWindow({ to: '2026-01-30' }).from.toISOString()).toBe(
      '2026-01-01T00:00:00.000Z',
    );
  });
  it.each([
    { from: '2026-01-02', to: '2026-01-01T00:00:00Z' },
    { from: '2024-01-01', to: '2026-01-01' },
  ])('rejects reversed or excessive periods', (q) =>
    expect(() => reportWindow(q)).toThrow(),
  );
  it.each([
    { page: 0 },
    { limit: 51 },
    { level: 'A0' },
    { level: null },
    { topicId: '../private' },
    { teacherId: 'forged' },
    { from: '2026-02-30' },
    { from: '2026-01-01T00:00:00+07:00' },
  ])('rejects unsafe filter %j', (q) => {
    expect(
      validateSync(plainToInstance(ReportLearningQueryDto, q), {
        whitelist: true,
        forbidNonWhitelisted: true,
      }).length,
    ).toBeGreaterThan(0);
  });
  it('keeps unmarked and excused out of both absence and attendance denominator', () => {
    expect(
      attendanceMetrics({
        opportunities: 7,
        present: 1,
        late: 1,
        absent: 2,
        excused: 1,
        unmarked: 2,
      }),
    ).toMatchObject({ absent: 2, unmarked: 2, attendancePercent: 50 });
    expect(
      attendanceMetrics({
        opportunities: 1,
        present: 0,
        late: 0,
        absent: 0,
        excused: 0,
        unmarked: 1,
      }).attendancePercent,
    ).toBeNull();
  });
  it('preserves null score and zero completion-rate distinction', () => {
    expect(
      assignmentMetrics({
        recipients: 0,
        completed: 0,
        overdue: 0,
        scoredRecipients: 0,
        averageBestPercent: null,
      }).completionPercent,
    ).toBeNull();
    expect(
      assignmentMetrics({
        recipients: 2,
        completed: 0,
        overdue: 0,
        scoredRecipients: 0,
        averageBestPercent: null,
      }).completionPercent,
    ).toBe(0);
    expect(
      learningMetrics({
        startedRuns: 1,
        completedRuns: 0,
        scoredRuns: 0,
        totalScore: null,
        maxScore: null,
      }).accuracyPercent,
    ).toBeNull();
    expect(
      learningMetrics({
        startedRuns: 1,
        completedRuns: 1,
        scoredRuns: 1,
        totalScore: 0,
        maxScore: 25,
      }).accuracyPercent,
    ).toBe(0);
  });
});
