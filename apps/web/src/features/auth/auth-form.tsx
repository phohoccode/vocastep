'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import {
  ErrorNotice,
  inputClass,
  Loading,
  primaryButton,
  secondaryButton,
} from '@/components/ui';
import { api, ApiClientError } from '@/lib/api-client';
import { safeNextPath } from '@/lib/safe-next';
import { resolveAuthDestination } from '@/lib/role-routing';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  Sparkles,
  User,
} from 'lucide-react';

export function AuthForm({ register = false }: { register?: boolean }) {
  const {
    status,
    session,
    user,
    level,
    error: sessionError,
    logoutNotice,
    logout,
  } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const submitting = useRef(false);
  const router = useRouter();
  const search = useSearchParams();
  const rawNext = search.get('next');
  const safeNext = safeNextPath(rawNext);

  useEffect(() => {
    if (status === 'authenticated' && user) {
      router.replace(resolveAuthDestination(user, safeNext, level));
    }
  }, [status, user, router, safeNext, level]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || status === 'loading') return;
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') ?? '')
      .trim()
      .toLowerCase();
    const password = String(form.get('password') ?? '');
    const displayName = String(form.get('displayName') ?? '').trim();
    const fields: Record<string, string> = {};
    if (
      !email ||
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    )
      fields.email = 'Nhập email hợp lệ (tối đa 254 ký tự).';
    if (password.length < (register ? 12 : 1) || password.length > 128)
      fields.password = register
        ? 'Mật khẩu cần từ 12 đến 128 ký tự.'
        : 'Nhập mật khẩu (tối đa 128 ký tự).';
    if (
      register &&
      (!displayName ||
        displayName.length > 100 ||
        /[\u0000-\u001f\u007f]/.test(displayName))
    )
      fields.displayName =
        'Tên hiển thị cần từ 1 đến 100 ký tự, không có ký tự điều khiển.';
    setFieldErrors(fields);
    setError(null);
    if (Object.keys(fields).length) return;
    submitting.current = true;
    setPending(true);
    try {
      if (register) {
        await api.register({ email, password, displayName });
        const params = new URLSearchParams({ registered: '1' });
        if (safeNext) params.set('next', safeNext);
        router.replace(`/login?${params}`);
      } else {
        await session.login({ email, password });
        const authedUser = session.getSnapshot().user;
        router.replace(resolveAuthDestination(authedUser, safeNext, level));
      }
    } catch (failure) {
      setError(failure);
      if (failure instanceof ApiClientError) {
        const mapped: Record<string, string> = {};
        for (const detail of failure.details) {
          if (['email', 'password', 'displayName'].includes(detail.field))
            mapped[detail.field] =
              'Thông tin chưa hợp lệ. Kiểm tra định dạng và độ dài yêu cầu.';
        }
        setFieldErrors(mapped);
      }
    } finally {
      submitting.current = false;
      setPending(false);
    }
  }

  if (status === 'loading' || status === 'authenticated')
    return <Loading>Đang kiểm tra phiên đăng nhập…</Loading>;
  const nextQuery = safeNext ? `?next=${encodeURIComponent(safeNext)}` : '';

  return (
    <div className="w-full space-y-5">
      <header className="space-y-2.5 text-left mb-6">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary-soft/80 px-3 py-1 text-xs font-semibold text-primary">
          <Sparkles aria-hidden className="size-3.5 text-primary" />
          <span>Bắt đầu hành trình từ vựng</span>
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          {register ? 'Tạo tài khoản VocaStep' : 'Chào mừng bạn trở lại'}
        </h1>
        <p className="text-sm text-text-muted leading-relaxed">
          {register
            ? 'Một tài khoản học viên để khám phá từ vựng theo mục tiêu của bạn.'
            : 'Đăng nhập để chọn trình độ và khám phá các chủ đề.'}
        </p>
      </header>

      {!register && search.get('registered') === '1' && (
        <div
          role="status"
          className="mb-5 flex items-center gap-3 rounded-xl border border-success/30 bg-success/10 p-4 text-sm font-medium text-success"
        >
          <CheckCircle2 aria-hidden className="size-5 shrink-0" />
          <span>Tạo tài khoản thành công. Hãy đăng nhập để tiếp tục.</span>
        </div>
      )}

      {logoutNotice && (
        <div
          className="mb-5 space-y-3 rounded-xl border border-accent/40 bg-accent-soft/80 p-4 text-sm text-accent-foreground"
          role="status"
        >
          <p className="font-medium">{logoutNotice}</p>
          {logoutNotice !== 'Đã đăng xuất.' && (
            <Button
              type="button"
              className={secondaryButton}
              disabled={pending}
              onClick={async () => {
                setPending(true);
                try {
                  await logout();
                } finally {
                  setPending(false);
                }
              }}
            >
              Thử đăng xuất lại
            </Button>
          )}
        </div>
      )}

      {(error || sessionError) && (
        <div className="mb-5">
          <ErrorNotice error={error ?? sessionError} auth />
        </div>
      )}

      {Object.keys(fieldErrors).length > 0 && (
        <p role="alert" className="mb-4 text-sm font-semibold text-error">
          Vui lòng kiểm tra các trường được đánh dấu.
        </p>
      )}

      <form onSubmit={submit} noValidate className="space-y-4">
        {register && (
          <div className="space-y-1.5">
            <Label
              className="flex items-center gap-2 font-medium text-foreground text-sm"
              htmlFor="displayName"
            >
              <User aria-hidden className="size-4 text-primary" />
              <span>Tên hiển thị</span>
            </Label>
            <Input
              className={inputClass}
              id="displayName"
              name="displayName"
              placeholder="Ví dụ: Minh Anh"
              autoComplete="nickname"
              required
              maxLength={100}
              disabled={pending}
              aria-invalid={!!fieldErrors.displayName}
              aria-describedby={
                fieldErrors.displayName ? 'displayName-error' : undefined
              }
            />
            {fieldErrors.displayName && (
              <p
                id="displayName-error"
                className="text-xs font-medium text-error"
              >
                {fieldErrors.displayName}
              </p>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <Label
            className="flex items-center gap-2 font-medium text-foreground text-sm"
            htmlFor="email"
          >
            <Mail aria-hidden className="size-4 text-primary" />
            <span>Email</span>
          </Label>
          <Input
            className={inputClass}
            id="email"
            name="email"
            type="email"
            placeholder="ten@example.com"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            maxLength={254}
            disabled={pending}
            aria-invalid={!!fieldErrors.email}
            aria-describedby={fieldErrors.email ? 'email-error' : undefined}
          />
          {fieldErrors.email && (
            <p id="email-error" className="text-xs font-medium text-error">
              {fieldErrors.email}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label
            className="flex items-center gap-2 font-medium text-foreground text-sm"
            htmlFor="password"
          >
            <LockKeyhole aria-hidden className="size-4 text-primary" />
            <span>Mật khẩu</span>
          </Label>
          <div className="relative">
            <Input
              className={`${inputClass} pr-28`}
              id="password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete={register ? 'new-password' : 'current-password'}
              required
              minLength={register ? 12 : 1}
              maxLength={128}
              disabled={pending}
              aria-invalid={!!fieldErrors.password}
              aria-describedby={
                fieldErrors.password
                  ? 'password-error'
                  : register
                    ? 'password-hint'
                    : undefined
              }
            />
            <Button
              type="button"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-8 h-8 px-2.5 text-xs font-medium text-primary hover:bg-primary-soft/60 rounded-md"
              aria-controls="password"
              variant="ghost"
              aria-pressed={showPassword}
              onClick={() => setShowPassword(!showPassword)}
            >
              {showPassword ? (
                <>
                  <EyeOff aria-hidden className="size-3.5 mr-1" /> Ẩn mật khẩu
                </>
              ) : (
                <>
                  <Eye aria-hidden className="size-3.5 mr-1" /> Hiện mật khẩu
                </>
              )}
            </Button>
          </div>
          {register && (
            <p id="password-hint" className="text-xs text-text-muted">
              12–128 ký tự. Bạn có thể dùng một cụm từ dễ nhớ.
            </p>
          )}
          {fieldErrors.password && (
            <p id="password-error" className="text-xs font-medium text-error">
              {fieldErrors.password}
            </p>
          )}
        </div>

        <div className="pt-2">
          <Button
            type="submit"
            className={`${primaryButton} w-full text-base font-semibold shadow-xs hover:shadow-sm`}
            disabled={pending}
          >
            {pending ? (
              'Đang xử lý…'
            ) : (
              <>
                <CheckCircle2 aria-hidden className="size-4" />{' '}
                {register ? 'Tạo tài khoản' : 'Đăng nhập'}
              </>
            )}
          </Button>
        </div>
      </form>

      <div className="mt-6 border-t border-border/60 pt-4 text-center">
        <p className="text-sm text-text-muted">
          {register ? 'Đã có tài khoản? ' : 'Chưa có tài khoản? '}
          <Link
            className="inline-flex min-h-11 items-center font-bold text-primary underline underline-offset-4 hover:text-primary-hover"
            href={(register ? '/login' : '/register') + nextQuery}
          >
            {register ? 'Đăng nhập' : 'Đăng ký'}
          </Link>
        </p>
      </div>
    </div>
  );
}
