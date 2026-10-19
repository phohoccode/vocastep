'use client';

import { useState } from 'react';
import { Calendar, RotateCcw, AlertCircle, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';

export interface PeriodFilterValue {
  from?: string;
  to?: string;
}

interface PeriodFilterProps {
  value: PeriodFilterValue;
  onChange: (value: PeriodFilterValue) => void;
  disabled?: boolean;
}

function toIsoDate(d: Date): string {
  return d.toISOString().split('T')[0];
}

export function PeriodFilter({ value, onChange, disabled }: PeriodFilterProps) {
  const [mode, setMode] = useState<'preset' | 'custom'>(() => {
    return value.from || value.to ? 'custom' : 'preset';
  });
  const [activePreset, setActivePreset] = useState<string>(() => {
    return value.from || value.to ? '' : '30d';
  });
  const [customFrom, setCustomFrom] = useState(value.from ?? '');
  const [customTo, setCustomTo] = useState(value.to ?? '');
  const [validationError, setValidationError] = useState<string | null>(null);

  const applyPreset = (days: number, key: string) => {
    setActivePreset(key);
    setMode('preset');
    setValidationError(null);
    if (days === 0) {
      // Default 30-day window without sending from/to
      setCustomFrom('');
      setCustomTo('');
      onChange({});
      return;
    }
    const end = new Date();
    const start = new Date(end.getTime() - days * 86400000);
    const fromStr = toIsoDate(start);
    const toStr = toIsoDate(end);
    setCustomFrom(fromStr);
    setCustomTo(toStr);
    onChange({ from: fromStr, to: toStr });
  };

  const handleApplyCustom = () => {
    setValidationError(null);
    if (!customFrom && !customTo) {
      onChange({});
      return;
    }

    if (customFrom && customTo) {
      const fromTime = new Date(`${customFrom}T00:00:00.000Z`).getTime();
      const toTime = new Date(`${customTo}T00:00:00.000Z`).getTime();
      if (!Number.isFinite(fromTime) || !Number.isFinite(toTime)) {
        setValidationError('Định dạng ngày không hợp lệ.');
        return;
      }
      if (fromTime > toTime) {
        setValidationError('Ngày bắt đầu không được lớn hơn ngày kết thúc.');
        return;
      }
      const daysDiff = (toTime - fromTime) / 86400000;
      if (daysDiff > 366) {
        setValidationError('Khoảng thời gian tối đa là 366 ngày (1 năm).');
        return;
      }
    }

    setActivePreset('');
    onChange({
      from: customFrom.trim() || undefined,
      to: customTo.trim() || undefined,
    });
  };

  const handleReset = () => {
    setActivePreset('30d');
    setMode('preset');
    setCustomFrom('');
    setCustomTo('');
    setValidationError(null);
    onChange({});
  };

  const hasActiveFilter = Boolean(value.from || value.to);

  return (
    <div className="space-y-3 rounded-2xl border border-border/80 bg-surface p-4 shadow-card">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Calendar aria-hidden className="size-4 text-primary" />
            <span>Khoảng thời gian:</span>
          </span>

          {/* Quick presets */}
          <div
            role="group"
            aria-label="Chọn khoảng thời gian nhanh"
            className="flex items-center gap-1 rounded-xl bg-muted/60 p-1 border border-border/50 text-xs"
          >
            <button
              type="button"
              disabled={disabled}
              onClick={() => applyPreset(7, '7d')}
              className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
                activePreset === '7d'
                  ? 'bg-surface text-primary font-semibold shadow-2xs'
                  : 'text-text-muted hover:text-foreground'
              }`}
            >
              7 ngày qua
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => applyPreset(0, '30d')}
              className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
                activePreset === '30d'
                  ? 'bg-surface text-primary font-semibold shadow-2xs'
                  : 'text-text-muted hover:text-foreground'
              }`}
            >
              30 ngày qua (mặc định)
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => applyPreset(90, '90d')}
              className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
                activePreset === '90d'
                  ? 'bg-surface text-primary font-semibold shadow-2xs'
                  : 'text-text-muted hover:text-foreground'
              }`}
            >
              90 ngày qua
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => setMode('custom')}
              className={`px-2.5 py-1 rounded-lg font-medium transition-all ${
                mode === 'custom' || (!activePreset && hasActiveFilter)
                  ? 'bg-surface text-primary font-semibold shadow-2xs'
                  : 'text-text-muted hover:text-foreground'
              }`}
            >
              Tùy chỉnh
            </button>
          </div>
        </div>

        {/* Active filter badge & reset button */}
        <div className="flex items-center gap-2 flex-wrap">
          {hasActiveFilter && (
            <Badge
              variant="secondary"
              className="text-xs bg-primary/10 text-primary"
            >
              Đang lọc: {value.from ?? '...'} → {value.to ?? '...'}
            </Badge>
          )}

          {hasActiveFilter && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled}
              onClick={handleReset}
              className="h-8 gap-1.5 text-xs text-text-muted hover:text-foreground"
            >
              <RotateCcw aria-hidden className="size-3" />
              <span>Đặt lại</span>
            </Button>
          )}
        </div>
      </div>

      {/* Custom Date Inputs when custom mode is open */}
      {(mode === 'custom' || (!activePreset && hasActiveFilter)) && (
        <div className="pt-2 border-t border-border/50 flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="space-y-1">
            <Label
              htmlFor="report-filter-from"
              className="text-xs text-text-muted"
            >
              Từ ngày (YYYY-MM-DD)
            </Label>
            <Input
              id="report-filter-from"
              type="date"
              disabled={disabled}
              value={customFrom}
              onChange={(e) => {
                setCustomFrom(e.target.value);
                setValidationError(null);
              }}
              className="h-8 text-xs w-full sm:w-40"
            />
          </div>

          <div className="space-y-1">
            <Label
              htmlFor="report-filter-to"
              className="text-xs text-text-muted"
            >
              Đến ngày (YYYY-MM-DD)
            </Label>
            <Input
              id="report-filter-to"
              type="date"
              disabled={disabled}
              value={customTo}
              onChange={(e) => {
                setCustomTo(e.target.value);
                setValidationError(null);
              }}
              className="h-8 text-xs w-full sm:w-40"
            />
          </div>

          <Button
            type="button"
            size="sm"
            disabled={disabled}
            onClick={handleApplyCustom}
            className="h-8 text-xs"
          >
            Áp dụng
          </Button>
        </div>
      )}

      {validationError && (
        <div className="flex items-center gap-2 text-xs text-destructive font-medium pt-1">
          <AlertCircle aria-hidden className="size-3.5 shrink-0" />
          <span>{validationError}</span>
        </div>
      )}

      <div className="flex items-center gap-1.5 text-[11px] text-text-muted">
        <Info aria-hidden className="size-3 text-primary/80 shrink-0" />
        <span>
          Khung thời gian báo cáo được chuẩn hóa theo giờ quốc tế UTC (tối đa
          366 ngày). Sự kiện tương lai được loại trừ tại thời điểm truy vấn.
        </span>
      </div>
    </div>
  );
}
