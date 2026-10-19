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
import { CheckCircle2, Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react';

export function AuthForm({ register = false }: { register?: boolean }) {
  const {
    status,
    session,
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
  const next = safeNextPath(search.get('next'));
  const destination =
    next && !/^\/(login|register)(\/|\?|#|$)/.test(next)
      ? next
      : level
        ? '/topics'
        : '/levels';

  useEffect(() => {
    if (status === 'authenticated') router.replace(destination);
  }, [status, router, destination]);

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
        if (next) params.set('next', next);
        router.replace(`/login?${params}`);
      } else {
        await session.login({ email, password });
        router.replace(destination);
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
  const nextQuery = next ? `?next=${encodeURIComponent(next)}` : '';
  return (
    <div className="mx-auto w-full max-w-md space-y-6">
      <header className="space-y-3">
        <p className="text-sm font-semibold text-primary">
          Bắt đầu hành trình từ vựng
        </p>
        <h1 className="text-2xl font-bold sm:text-3xl">
          {register ? 'Tạo tài khoản VocaStep' : 'Chào mừng bạn trở lại'}
        </h1>
        <p className="text-text-muted">
          {register
            ? 'Một tài khoản học viên để khám phá từ vựng theo mục tiêu của bạn.'
            : 'Đăng nhập để chọn trình độ và khám phá các chủ đề.'}
        </p>
      </header>
      {!register && search.get('registered') === '1' && (
        <p role="status" className="rounded-control bg-primary-soft p-4">
          Tạo tài khoản thành công. Hãy đăng nhập để tiếp tục.
        </p>
      )}
      {logoutNotice && (
        <div
          className="space-y-3 rounded-control bg-accent-soft p-4"
          role="status"
        >
          <p>{logoutNotice}</p>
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
        <ErrorNotice error={error ?? sessionError} auth />
      )}
      {Object.keys(fieldErrors).length > 0 && (
        <p role="alert" className="text-sm text-error">
          Vui lòng kiểm tra các trường được đánh dấu.
        </p>
      )}
      <form onSubmit={submit} noValidate className="space-y-5">
        {register && (
          <div className="space-y-2">
            <Label className="block font-medium" htmlFor="displayName">
              Tên hiển thị
            </Label>
            <Input
              className={inputClass}
              id="displayName"
              name="displayName"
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
              <p id="displayName-error" className="text-sm text-error">
                {fieldErrors.displayName}
              </p>
            )}
          </div>
        )}
        <div className="space-y-2">
          <Label
            className="flex items-center gap-2 space-y-0 font-medium"
            htmlFor="email"
          >
            <Mail aria-hidden />
            Email
          </Label>
          <Input
            className={inputClass}
            id="email"
            name="email"
            type="email"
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
            <p id="email-error" className="text-sm text-error">
              {fieldErrors.email}
            </p>
          )}
        </div>
        <div className="space-y-2">
          <Label
            className="flex items-center gap-2 space-y-0 font-medium"
            htmlFor="password"
          >
            <LockKeyhole aria-hidden />
            Mật khẩu
          </Label>
          <Input
            className={inputClass}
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
            className="min-h-11 text-sm font-medium text-primary"
            aria-controls="password"
            variant="ghost"
            aria-pressed={showPassword}
            onClick={() => setShowPassword(!showPassword)}
          >
            {showPassword ? (
              <>
                <EyeOff aria-hidden /> Ẩn mật khẩu
              </>
            ) : (
              <>
                <Eye aria-hidden /> Hiện mật khẩu
              </>
            )}
          </Button>
          {register && (
            <p id="password-hint" className="text-sm text-text-muted">
              12–128 ký tự. Bạn có thể dùng một cụm từ dễ nhớ.
            </p>
          )}
          {fieldErrors.password && (
            <p id="password-error" className="text-sm text-error">
              {fieldErrors.password}
            </p>
          )}
        </div>
        <Button
          type="submit"
          className={`${primaryButton} w-full`}
          disabled={pending}
        >
          {pending ? (
            'Đang xử lý…'
          ) : (
            <>
              <CheckCircle2 aria-hidden />{' '}
              {register ? 'Tạo tài khoản' : 'Đăng nhập'}
            </>
          )}
        </Button>
      </form>
      <p className="text-sm text-text-muted">
        {register ? 'Đã có tài khoản? ' : 'Chưa có tài khoản? '}
        <Link
          className="inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4"
          href={(register ? '/login' : '/register') + nextQuery}
        >
          {register ? 'Đăng nhập' : 'Đăng ký'}
        </Link>
      </p>
    </div>
  );
}
