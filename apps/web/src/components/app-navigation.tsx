'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BarChart3,
  BookOpen,
  CalendarCheck,
  ChevronDown,
  ClipboardList,
  FileText,
  FolderOpen,
  GraduationCap,
  Image,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  UploadCloud,
  UserRound,
  Users,
} from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
  SheetHeader,
  SheetTrigger,
  SheetClose,
} from '@/components/ui/sheet';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';

export function AppNavigation({
  admin = false,
  isAdmin,
  role,
  onLogout,
  busy,
  name,
}: {
  admin?: boolean;
  isAdmin: boolean;
  role?: string;
  onLogout: () => void;
  busy: boolean;
  name: string;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const effectiveRole = role ?? (isAdmin ? 'ADMIN' : 'STUDENT');

  const links = admin
    ? [
        ...(isAdmin
          ? [
              { href: '/admin/content', label: 'Chủ đề', icon: FolderOpen },
              {
                href: '/admin/content/entries',
                label: 'Từ & nghĩa',
                icon: FileText,
              },
              {
                href: '/admin/content/media',
                label: 'Media & duyệt',
                icon: Image,
              },
              {
                href: '/admin/content/bulk-import',
                label: 'Nhập hàng loạt',
                icon: UploadCloud,
              },
            ]
          : []),
        { href: '/topics', label: 'Kho chủ đề', icon: BookOpen },
      ]
    : effectiveRole === 'ADMIN'
      ? [
          {
            href: '/admin/content',
            label: 'Content Studio',
            icon: ShieldCheck,
          },
          { href: '/topics', label: 'Chủ đề', icon: BookOpen },
          { href: '/levels', label: 'Trình độ', icon: GraduationCap },
        ]
      : effectiveRole === 'TEACHER'
        ? [
            { href: '/teacher/classrooms', label: 'Lớp học', icon: Users },
            {
              href: '/teacher/assignments',
              label: 'Bài tập',
              icon: ClipboardList,
            },
            {
              href: '/teacher/attendance',
              label: 'Điểm danh',
              icon: CalendarCheck,
            },
            { href: '/teacher/reports', label: 'Báo cáo', icon: BarChart3 },
            { href: '/topics', label: 'Chủ đề', icon: BookOpen },
            { href: '/levels', label: 'Trình độ', icon: GraduationCap },
          ]
        : [
            { href: '/dashboard', label: 'Tổng quan', icon: LayoutDashboard },
            { href: '/assignments', label: 'Bài tập', icon: ClipboardList },
            { href: '/classrooms', label: 'Lớp học', icon: Users },
            { href: '/attendance', label: 'Điểm danh', icon: CalendarCheck },
            { href: '/levels', label: 'Trình độ', icon: GraduationCap },
            { href: '/topics', label: 'Chủ đề', icon: BookOpen },
          ];

  const renderLinks = (mobile: boolean) =>
    links.map(({ href, label, icon: Icon }) => {
      const isActive =
        path === href || (href !== '/' && path.startsWith(`${href}/`));
      const link = (
        <Link
          href={href}
          aria-current={isActive ? 'page' : undefined}
          className={cn(
            buttonVariants({
              variant: isActive ? 'secondary' : 'ghost',
              size: 'sm',
            }),
            'transition-all duration-150',
            isActive
              ? 'bg-surface font-semibold text-primary shadow-2xs border border-border/50'
              : 'text-text-muted hover:text-foreground hover:bg-surface/60',
            mobile && 'w-full justify-start text-base py-3 min-h-12',
          )}
        >
          <Icon
            aria-hidden
            className={cn(
              'size-4',
              isActive ? 'text-primary' : 'text-text-muted',
            )}
          />
          <span>{label}</span>
        </Link>
      );
      return mobile ? (
        <SheetClose asChild key={href}>
          {link}
        </SheetClose>
      ) : (
        <span key={href}>{link}</span>
      );
    });

  return (
    <>
      <nav
        aria-label={admin ? 'Điều hướng quản trị' : 'Điều hướng học viên'}
        className="hidden items-center gap-2 lg:flex"
      >
        <div className="flex items-center gap-1 rounded-xl border border-border/60 bg-muted/50 p-1 shadow-2xs backdrop-blur-xs">
          {renderLinks(false)}
        </div>
        <div className="ml-2 pl-2 border-l border-border/60">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                aria-label="Tài khoản"
                className="gap-2 rounded-xl border-border/80 bg-surface px-3 py-2 text-sm font-medium shadow-2xs hover:bg-muted/60"
              >
                <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <UserRound aria-hidden className="size-3.5" />
                </span>
                <span className="max-w-32 truncate">{name}</span>
                <ChevronDown
                  aria-hidden
                  className="size-3.5 text-text-muted opacity-70"
                />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-56 rounded-xl border-border/80 p-1.5 shadow-md"
            >
              <DropdownMenuLabel className="px-3 py-2">
                <p className="text-xs font-normal text-text-muted">
                  Đang đăng nhập với
                </p>
                <p className="truncate font-semibold text-foreground">{name}</p>
                <span className="mt-1 inline-block rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold tracking-wider text-primary">
                  {effectiveRole === 'TEACHER' ? 'GIÁO VIÊN' : effectiveRole}
                </span>
              </DropdownMenuLabel>
              <DropdownMenuSeparator className="my-1 border-border/60" />
              <DropdownMenuItem
                disabled={busy}
                onSelect={onLogout}
                className="gap-2 rounded-lg px-3 py-2 text-destructive focus:bg-destructive/10 focus:text-destructive"
              >
                <LogOut aria-hidden className="size-4" />
                <span>{busy ? 'Đang đăng xuất…' : 'Đăng xuất'}</span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </nav>

      <Sheet open={open} onOpenChange={setOpen}>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <SheetTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  className="rounded-xl border-border/80 lg:hidden shadow-2xs hover:bg-muted/60"
                  aria-label="Mở điều hướng"
                >
                  <Menu aria-hidden className="size-5" />
                </Button>
              </SheetTrigger>
            </TooltipTrigger>
            <TooltipContent>Điều hướng</TooltipContent>
          </Tooltip>
        </TooltipProvider>
        <SheetContent className="flex flex-col overflow-y-auto p-6 sm:max-w-sm">
          <SheetHeader className="px-0 pb-4 text-left border-b border-border/60">
            <SheetTitle className="text-xl font-extrabold tracking-tight text-foreground">
              Voca<span className="text-primary">Step</span>
            </SheetTitle>
            <SheetDescription className="text-sm text-text-muted">
              Học từng bước, tiến xa hơn mỗi ngày.
            </SheetDescription>
          </SheetHeader>

          {/* User profile card inside mobile menu */}
          <div className="my-4 flex items-center gap-3 rounded-xl border border-border/60 bg-muted/40 p-3.5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground font-bold shadow-xs">
              {name.charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-foreground text-sm">
                {name}
              </p>
              <p className="text-xs text-text-muted">
                {effectiveRole === 'ADMIN'
                  ? 'Quản trị viên Studio'
                  : effectiveRole === 'TEACHER'
                    ? 'Giáo viên'
                    : 'Tài khoản học viên'}
              </p>
            </div>
          </div>

          <nav
            aria-label="Điều hướng di động"
            className="flex flex-col gap-1.5 flex-1"
          >
            {renderLinks(true)}
          </nav>

          <Separator className="my-4 border-border/60" />

          <Button
            variant="outline"
            onClick={onLogout}
            disabled={busy}
            className="w-full justify-start gap-2 rounded-xl border-destructive/20 text-destructive hover:bg-destructive/10 hover:text-destructive min-h-12"
          >
            <LogOut aria-hidden className="size-4" />
            <span>{busy ? 'Đang đăng xuất…' : 'Đăng xuất'}</span>
          </Button>
        </SheetContent>
      </Sheet>
    </>
  );
}
