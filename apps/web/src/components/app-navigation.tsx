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
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  UploadCloud,
  UserRound,
  Users,
  ClipboardCheck,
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

  // Admin Catalog links (Core content)
  const adminCatalogLinks = [
    {
      href: '/admin/content',
      label: 'Chủ đề',
      icon: FolderOpen,
      isActive: path === '/admin/content' || path.startsWith('/admin/content/topics'),
    },
    {
      href: '/admin/content/entries',
      label: 'Từ & nghĩa',
      icon: FileText,
      isActive: path.startsWith('/admin/content/entries'),
    },
    {
      href: '/admin/content/media',
      label: 'Media',
      icon: Image,
      isActive: path.startsWith('/admin/content/media'),
    },
  ];

  // Admin Workflow links (Batch operations & Quality review)
  const adminWorkflowLinks = [
    {
      href: '/admin/content/bulk-import',
      label: 'Nhập hàng loạt',
      description: 'Quy trình nhập CSV/JSON 4 bước',
      icon: UploadCloud,
      isActive: path.startsWith('/admin/content/bulk-import'),
    },
    {
      href: '/admin/content/batches',
      label: 'Đợt nhập',
      description: 'Theo dõi tiến trình & sửa lỗi từng dòng',
      icon: Layers,
      isActive: path.startsWith('/admin/content/batches'),
    },
    {
      href: '/admin/content/review',
      label: 'Hàng đợi duyệt',
      description: 'Thẩm định chủ đề DRAFT & duyệt media',
      icon: ClipboardCheck,
      isActive:
        path.startsWith('/admin/content/review') ||
        path.startsWith('/admin/content/review-queue'),
    },
  ];

  const activeWorkflow = adminWorkflowLinks.find((item) => item.isActive);
  const isWorkflowActive = Boolean(activeWorkflow);
  const workflowTriggerLabel = activeWorkflow
    ? activeWorkflow.label
    : 'Xử lý hàng loạt';
  const WorkflowTriggerIcon = activeWorkflow ? activeWorkflow.icon : Layers;

  const learnerCatalogLink = {
    href: '/topics',
    label: 'Kho chủ đề',
    icon: BookOpen,
    isActive: path.startsWith('/topics'),
  };

  // Standard non-admin links
  const links = effectiveRole === 'ADMIN'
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
            'transition-all duration-150 whitespace-nowrap shrink-0 font-medium',
            isActive
              ? 'bg-surface font-semibold text-primary shadow-2xs border border-border/50'
              : 'text-text-muted hover:text-foreground hover:bg-surface/60',
            mobile && 'w-full justify-start text-base py-3 min-h-12',
          )}
        >
          <Icon
            aria-hidden
            className={cn(
              'size-4 shrink-0',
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
        {admin && isAdmin ? (
          <div className="flex items-center gap-1 rounded-xl border border-border/60 bg-muted/50 p-1 shadow-2xs backdrop-blur-xs">
            {/* 1. Core Catalog Links */}
            {adminCatalogLinks.map(({ href, label, icon: Icon, isActive }) => (
              <Link
                key={href}
                href={href}
                aria-current={isActive ? 'page' : undefined}
                className={cn(
                  buttonVariants({
                    variant: isActive ? 'secondary' : 'ghost',
                    size: 'sm',
                  }),
                  'transition-all duration-150 whitespace-nowrap shrink-0 font-medium',
                  isActive
                    ? 'bg-surface font-semibold text-primary shadow-2xs border border-border/50'
                    : 'text-text-muted hover:text-foreground hover:bg-surface/60',
                )}
              >
                <Icon
                  aria-hidden
                  className={cn(
                    'size-4 shrink-0',
                    isActive ? 'text-primary' : 'text-text-muted',
                  )}
                />
                <span>{label}</span>
              </Link>
            ))}

            {/* 2. Workflow Dropdown (Nhập hàng loạt, Đợt nhập, Hàng đợi duyệt) */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant={isWorkflowActive ? 'secondary' : 'ghost'}
                  size="sm"
                  className={cn(
                    'transition-all duration-150 whitespace-nowrap shrink-0 gap-1.5 font-medium cursor-pointer',
                    isWorkflowActive
                      ? 'bg-surface font-semibold text-primary shadow-2xs border border-border/50'
                      : 'text-text-muted hover:text-foreground hover:bg-surface/60',
                  )}
                >
                  <WorkflowTriggerIcon
                    aria-hidden
                    className={cn(
                      'size-4 shrink-0',
                      isWorkflowActive ? 'text-primary' : 'text-text-muted',
                    )}
                  />
                  <span>{workflowTriggerLabel}</span>
                  <ChevronDown
                    aria-hidden
                    className="size-3.5 opacity-70 shrink-0 text-text-muted"
                  />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="center"
                sideOffset={6}
                className="w-72 rounded-2xl border-border/80 bg-surface/95 p-1.5 shadow-lg backdrop-blur-md"
              >
                <DropdownMenuLabel className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-text-muted">
                  Quy trình & Hàng loạt
                </DropdownMenuLabel>
                <DropdownMenuSeparator className="my-1 border-border/60" />
                {adminWorkflowLinks.map(
                  ({ href, label, description, icon: ItemIcon, isActive }) => (
                    <DropdownMenuItem asChild key={href}>
                      <Link
                        href={href}
                        className={cn(
                          'flex items-start gap-3 rounded-xl p-2.5 cursor-pointer transition-colors outline-none',
                          isActive
                            ? 'bg-primary/10 text-primary font-semibold'
                            : 'hover:bg-muted/70 text-foreground',
                        )}
                      >
                        <span
                          className={cn(
                            'flex size-8 shrink-0 items-center justify-center rounded-lg mt-0.5',
                            isActive
                              ? 'bg-primary text-primary-foreground shadow-2xs'
                              : 'bg-muted/70 text-text-muted',
                          )}
                        >
                          <ItemIcon className="size-4 shrink-0" aria-hidden />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold flex items-center justify-between">
                            <span>{label}</span>
                            {isActive && (
                              <span className="size-1.5 rounded-full bg-primary" />
                            )}
                          </div>
                          <p className="text-xs text-text-muted line-clamp-1 mt-0.5 font-normal">
                            {description}
                          </p>
                        </div>
                      </Link>
                    </DropdownMenuItem>
                  ),
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            {/* Separator before learner catalog */}
            <Separator
              orientation="vertical"
              className="h-4 mx-0.5 bg-border/60"
            />

            {/* 3. Learner Catalog */}
            <Link
              href={learnerCatalogLink.href}
              aria-current={learnerCatalogLink.isActive ? 'page' : undefined}
              className={cn(
                buttonVariants({
                  variant: learnerCatalogLink.isActive ? 'secondary' : 'ghost',
                  size: 'sm',
                }),
                'transition-all duration-150 whitespace-nowrap shrink-0 font-medium',
                learnerCatalogLink.isActive
                  ? 'bg-surface font-semibold text-primary shadow-2xs border border-border/50'
                  : 'text-text-muted hover:text-foreground hover:bg-surface/60',
              )}
            >
              <BookOpen
                aria-hidden
                className={cn(
                  'size-4 shrink-0',
                  learnerCatalogLink.isActive
                    ? 'text-primary'
                    : 'text-text-muted',
                )}
              />
              <span>{learnerCatalogLink.label}</span>
            </Link>
          </div>
        ) : (
          <div className="flex items-center gap-1 rounded-xl border border-border/60 bg-muted/50 p-1 shadow-2xs backdrop-blur-xs">
            {renderLinks(false)}
          </div>
        )}

        <div className="ml-2 pl-2 border-l border-border/60">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                aria-label="Tài khoản"
                className="gap-2 rounded-xl border-border/80 bg-surface px-3 py-2 text-sm font-medium shadow-2xs hover:bg-muted/60 shrink-0 cursor-pointer"
              >
                <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <UserRound aria-hidden className="size-3.5" />
                </span>
                <span className="max-w-28 truncate">{name}</span>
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
                className="gap-2 rounded-lg px-3 py-2 text-destructive focus:bg-destructive/10 focus:text-destructive cursor-pointer"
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

          {admin && isAdmin ? (
            <nav
              aria-label="Điều hướng di động"
              className="flex flex-col gap-4 flex-1"
            >
              {/* Nhóm 1: Nội dung */}
              <div className="space-y-1">
                <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-text-muted">
                  Nội dung Studio
                </p>
                {adminCatalogLinks.map(
                  ({ href, label, icon: Icon, isActive }) => (
                    <SheetClose asChild key={href}>
                      <Link
                        href={href}
                        aria-current={isActive ? 'page' : undefined}
                        className={cn(
                          buttonVariants({
                            variant: isActive ? 'secondary' : 'ghost',
                            size: 'sm',
                          }),
                          'w-full justify-start text-base py-3 min-h-12 whitespace-nowrap',
                          isActive
                            ? 'bg-surface font-semibold text-primary shadow-2xs border border-border/50'
                            : 'text-text-muted hover:text-foreground hover:bg-surface/60',
                        )}
                      >
                        <Icon
                          aria-hidden
                          className={cn(
                            'size-4 shrink-0',
                            isActive ? 'text-primary' : 'text-text-muted',
                          )}
                        />
                        <span>{label}</span>
                      </Link>
                    </SheetClose>
                  ),
                )}
              </div>

              {/* Nhóm 2: Quy trình & Hàng loạt */}
              <div className="space-y-1">
                <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-text-muted">
                  Quy trình & Hàng loạt
                </p>
                {adminWorkflowLinks.map(
                  ({ href, label, icon: Icon, isActive }) => (
                    <SheetClose asChild key={href}>
                      <Link
                        href={href}
                        aria-current={isActive ? 'page' : undefined}
                        className={cn(
                          buttonVariants({
                            variant: isActive ? 'secondary' : 'ghost',
                            size: 'sm',
                          }),
                          'w-full justify-start text-base py-3 min-h-12 whitespace-nowrap',
                          isActive
                            ? 'bg-surface font-semibold text-primary shadow-2xs border border-border/50'
                            : 'text-text-muted hover:text-foreground hover:bg-surface/60',
                        )}
                      >
                        <Icon
                          aria-hidden
                          className={cn(
                            'size-4 shrink-0',
                            isActive ? 'text-primary' : 'text-text-muted',
                          )}
                        />
                        <span>{label}</span>
                      </Link>
                    </SheetClose>
                  ),
                )}
              </div>

              {/* Nhóm 3: Góc nhìn học viên */}
              <div className="space-y-1">
                <p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-wider text-text-muted">
                  Góc nhìn học viên
                </p>
                <SheetClose asChild>
                  <Link
                    href={learnerCatalogLink.href}
                    aria-current={
                      learnerCatalogLink.isActive ? 'page' : undefined
                    }
                    className={cn(
                      buttonVariants({
                        variant: learnerCatalogLink.isActive
                          ? 'secondary'
                          : 'ghost',
                        size: 'sm',
                      }),
                      'w-full justify-start text-base py-3 min-h-12 whitespace-nowrap',
                      learnerCatalogLink.isActive
                        ? 'bg-surface font-semibold text-primary shadow-2xs border border-border/50'
                        : 'text-text-muted hover:text-foreground hover:bg-surface/60',
                    )}
                  >
                    <BookOpen
                      aria-hidden
                      className={cn(
                        'size-4 shrink-0',
                        learnerCatalogLink.isActive
                          ? 'text-primary'
                          : 'text-text-muted',
                      )}
                    />
                    <span>{learnerCatalogLink.label}</span>
                  </Link>
                </SheetClose>
              </div>
            </nav>
          ) : (
            <nav
              aria-label="Điều hướng di động"
              className="flex flex-col gap-1.5 flex-1"
            >
              {renderLinks(true)}
            </nav>
          )}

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
