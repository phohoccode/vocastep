'use client';

import React from 'react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  ShieldCheck,
  RefreshCw,
  KeyRound,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Server,
  FileText,
  Globe2,
} from 'lucide-react';
import type {
  EnrichmentCapabilities,
  ProviderCapabilityItem,
} from '@/lib/admin-enrichment-contracts';

interface ProviderStatusPanelProps {
  capabilities: EnrichmentCapabilities | null;
  isLoading: boolean;
  onRefresh: () => void;
  className?: string;
  onClose?: () => void;
}

export function ProviderStatusPanel({
  capabilities,
  isLoading,
  onRefresh,
  className = '',
  onClose,
}: ProviderStatusPanelProps) {
  const rawProviders = capabilities?.providers;
  const providers = React.useMemo(() => rawProviders ?? [], [rawProviders]);

  const summary = React.useMemo(() => {
    const total = providers.length;
    const lookupCount = providers.filter((p) => p.lookupAllowed).length;
    const applyCount = providers.filter((p) => p.applyAllowed).length;
    const liveCount = providers.filter(
      (p) => p.mode === 'LIVE' && p.lookupAllowed,
    ).length;
    return { total, lookupCount, applyCount, liveCount };
  }, [providers]);

  return (
    <Card
      className={`rounded-2xl border border-border/80 bg-surface/95 shadow-md p-5 space-y-4 backdrop-blur-xs max-h-[min(65vh,520px)] flex flex-col overflow-hidden ${className}`}
      role="region"
      aria-label="Bảng quản lý nguồn từ điển và trạng thái giấy phép"
    >
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-3 shrink-0">
        <div className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20 shrink-0">
            <Server className="size-4" aria-hidden />
          </span>
          <div>
            <h3 className="text-sm font-bold text-foreground flex items-center gap-2 flex-wrap">
              <span>Quản lý Nguồn Từ điển & Trạng thái Giấy phép</span>
              <Badge
                variant="outline"
                className="text-[10px] font-mono font-semibold uppercase tracking-wider bg-muted/60"
              >
                Stage 4 Provider Governance
              </Badge>
            </h3>
            <p className="text-xs text-text-muted mt-0.5">
              Phân định minh bạch 3 quyền độc lập: Cấu hình credentials, Quyền
              tra cứu live và Quyền lưu dữ liệu vào VocaStep.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Summary Pills */}
          <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-medium mr-2">
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-700 dark:text-sky-300 border border-sky-300/40"
              title="Số nguồn cho phép gọi API tra cứu"
            >
              <Globe2 className="size-3" aria-hidden />
              {summary.lookupCount}/{summary.total} Tra cứu
            </span>
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-300/40"
              title="Số nguồn cho phép áp dụng lưu vào DB bản nháp"
            >
              <ShieldCheck className="size-3" aria-hidden />
              {summary.applyCount}/{summary.total} Cho phép lưu
            </span>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={isLoading}
            className="h-8 text-xs font-semibold gap-1.5 cursor-pointer"
            title="Kiểm tra lại trạng thái capabilities từ backend NestJS"
          >
            <RefreshCw
              className={`size-3.5 ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden
            />
            <span>{isLoading ? 'Đang kiểm tra...' : 'Làm mới'}</span>
          </Button>

          {onClose && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClose}
              className="h-8 px-2 text-xs text-text-muted hover:text-foreground cursor-pointer"
              aria-label="Đóng bảng trạng thái"
            >
              Đóng
            </Button>
          )}
        </div>
      </div>

      {/* Scrollable Provider Grid & Notice */}
      <div className="flex-1 overflow-y-auto space-y-3.5 pr-1.5 overscroll-contain">
        {/* Provider List Grid */}
        <div className="grid gap-3 sm:grid-cols-2">
          {providers.map((p) => (
            <ProviderStatusCard key={p.id} provider={p} />
          ))}
        </div>

        {/* Security & Governance Notice Footer */}
        <div className="flex items-start gap-2.5 rounded-xl border border-border/70 bg-muted/30 p-3 text-xs text-text-muted">
          <HelpCircle className="size-4 shrink-0 mt-0.5 text-primary" aria-hidden />
          <div className="space-y-1">
            <p className="font-semibold text-foreground">
              Nguyên tắc bảo vệ dữ liệu & giấy phép (No Secret Leakage):
            </p>
            <p className="leading-relaxed">
              Hệ thống frontend không bao giờ truy cập hoặc hiển thị giá trị API
              Key. Toàn bộ thông tin xác thực được quản trị bảo mật trong biến môi
              trường phía máy chủ backend. Dữ liệu từ các nhà cung cấp chưa duyệt
              hợp đồng (như Cambridge/Oxford) hoặc giấy phép CC-BY-SA (Free
              Dictionary) sẽ bị chặn quyền lưu (Apply Blocked) tự động ở cả giao
              diện lẫn backend.
            </p>
          </div>
        </div>
      </div>
    </Card>
  );
}

function ProviderStatusCard({ provider }: { provider: ProviderCapabilityItem }) {
  const isSynthetic = provider.id === 'SYNTHETIC';
  const isLive = provider.mode === 'LIVE';

  return (
    <div
      className={`rounded-xl border p-3.5 transition-all space-y-3 ${
        provider.lookupAllowed
          ? 'border-border/80 bg-surface/90 hover:border-primary/40'
          : 'border-border/50 bg-muted/20 opacity-90'
      }`}
    >
      {/* Title & Mode */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h4 className="text-xs font-bold text-foreground">
              {provider.name}
            </h4>
            <Badge
              variant="outline"
              className={`text-[10px] font-mono px-1.5 py-0 ${
                isLive
                  ? 'border-sky-400 text-sky-700 bg-sky-50 dark:bg-sky-950/30 dark:text-sky-300'
                  : provider.mode === 'SYNTHETIC_TEST_ONLY'
                    ? 'border-amber-400 text-amber-700 bg-amber-50 dark:bg-amber-950/30 dark:text-amber-300'
                    : 'border-border text-text-muted bg-muted/40'
              }`}
            >
              {isLive ? 'LIVE HTTP' : provider.mode === 'SYNTHETIC_TEST_ONLY' ? 'SYNTHETIC TEST' : 'DISABLED'}
            </Badge>
          </div>
          <span className="text-[11px] font-mono text-text-muted">
            ID: {provider.id}
          </span>
        </div>

        {/* Overall Status Pill */}
        {provider.lookupAllowed ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="size-3.5" aria-hidden />
            <span>Sẵn sàng tra cứu</span>
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-400">
            <XCircle className="size-3.5" aria-hidden />
            <span>Chưa kích hoạt</span>
          </span>
        )}
      </div>

      {/* 3 Separate Concepts: Configured, LookupAllowed, ApplyAllowed */}
      <div className="grid grid-cols-3 gap-1.5 text-center text-[10px] font-medium pt-1 border-t border-border/40">
        {/* 1. Configured */}
        <div className="rounded-lg bg-muted/50 p-1.5 border border-border/40">
          <span className="block text-[9px] uppercase tracking-wider text-text-muted font-bold">
            Cấu hình
          </span>
          <span
            className={`font-semibold ${
              provider.configured
                ? 'text-foreground'
                : 'text-amber-700 dark:text-amber-400'
            }`}
          >
            {provider.configured
              ? provider.id === 'FREE_DICTIONARY' || provider.id === 'MANUAL'
                ? 'Không cần key'
                : isSynthetic
                  ? 'Test nội bộ'
                  : 'Đã cấu hình'
              : 'Chưa cấu hình'}
          </span>
        </div>

        {/* 2. Lookup Allowed */}
        <div className="rounded-lg bg-muted/50 p-1.5 border border-border/40">
          <span className="block text-[9px] uppercase tracking-wider text-text-muted font-bold">
            Tra cứu
          </span>
          <span
            className={`font-semibold ${
              provider.lookupAllowed
                ? 'text-sky-700 dark:text-sky-300'
                : 'text-destructive'
            }`}
          >
            {provider.lookupAllowed ? 'Cho phép' : 'Bị chặn'}
          </span>
        </div>

        {/* 3. Apply Allowed */}
        <div className="rounded-lg bg-muted/50 p-1.5 border border-border/40">
          <span className="block text-[9px] uppercase tracking-wider text-text-muted font-bold">
            Lưu vào DB
          </span>
          <span
            className={`font-semibold ${
              provider.applyAllowed
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-destructive'
            }`}
          >
            {provider.applyAllowed ? 'Cho phép' : 'Bị chặn'}
          </span>
        </div>
      </div>

      {/* Explanation / Reason text */}
      {provider.reasonText && (
        <p className="text-[11px] leading-relaxed text-text-muted bg-muted/30 p-2 rounded-lg border border-border/40">
          {provider.reasonText}
        </p>
      )}

      {/* Required Environment Variables (Safe display - variable names only) */}
      {provider.requiredEnvVarNames &&
        provider.requiredEnvVarNames.length > 0 && (
          <div className="space-y-1 text-[11px]">
            <span className="text-text-muted font-semibold flex items-center gap-1">
              <KeyRound className="size-3 text-text-muted" aria-hidden />
              <span>Biến môi trường cần thiết (Backend .env):</span>
            </span>
            <div className="flex flex-wrap gap-1">
              {provider.requiredEnvVarNames.map((envVar) => (
                <code
                  key={envVar}
                  className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[10px] text-foreground border border-border/60"
                >
                  {envVar}
                </code>
              ))}
            </div>
          </div>
        )}

      {/* License Notice / Restrictions */}
      {provider.licenseNotice && (
        <div className="flex items-start gap-1.5 text-[11px] text-text-muted pt-1 border-t border-border/30">
          <FileText className="size-3.5 shrink-0 mt-0.5 text-text-muted" aria-hidden />
          <span className="leading-tight">{provider.licenseNotice}</span>
        </div>
      )}
    </div>
  );
}
