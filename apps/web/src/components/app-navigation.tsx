'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BookOpen,
  ChevronDown,
  FileText,
  FolderOpen,
  GraduationCap,
  Image,
  LogOut,
  Menu,
  ShieldCheck,
  UserRound,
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
  onLogout,
  busy,
  name,
}: {
  admin?: boolean;
  isAdmin: boolean;
  onLogout: () => void;
  busy: boolean;
  name: string;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const links = admin
    ? [
        { href: '/levels', label: 'Học từ vựng', icon: GraduationCap },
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
            ]
          : []),
      ]
    : [
        { href: '/levels', label: 'Trình độ', icon: GraduationCap },
        { href: '/topics', label: 'Chủ đề', icon: BookOpen },
        ...(isAdmin
          ? [
              {
                href: '/admin/content',
                label: 'Content Studio',
                icon: ShieldCheck,
              },
            ]
          : []),
      ];
  const renderLinks = (mobile: boolean) =>
    links.map(({ href, label, icon: Icon }) => {
      const link = (
        <Link
          href={href}
          aria-current={path === href ? 'page' : undefined}
          className={cn(
            buttonVariants({ variant: path === href ? 'secondary' : 'ghost' }),
            mobile && 'w-full justify-start',
          )}
        >
          <Icon aria-hidden />
          {label}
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
        className="hidden items-center gap-1 lg:flex"
      >
        {renderLinks(false)}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" aria-label="Tài khoản">
              <UserRound aria-hidden />
              <ChevronDown aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="max-w-64">
            <DropdownMenuLabel className="break-words">
              {name}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem disabled={busy} onSelect={onLogout}>
              <LogOut aria-hidden />
              {busy ? 'Đang đăng xuất…' : 'Đăng xuất'}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </nav>
      <Sheet open={open} onOpenChange={setOpen}>
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <SheetTrigger asChild>
                <Button
                  variant="outline"
                  size="icon"
                  className="lg:hidden"
                  aria-label="Mở điều hướng"
                >
                  <Menu aria-hidden />
                </Button>
              </SheetTrigger>
            </TooltipTrigger>
            <TooltipContent>Điều hướng</TooltipContent>
          </Tooltip>
        </TooltipProvider>
        <SheetContent className="overflow-y-auto p-5">
          <SheetHeader className="px-0 pr-12">
            <SheetTitle>VocaStep</SheetTitle>
            <SheetDescription>Học từng bước, tiến xa hơn.</SheetDescription>
          </SheetHeader>
          <nav aria-label="Điều hướng di động" className="flex flex-col gap-2">
            {renderLinks(true)}
          </nav>
          <Separator />
          <p className="break-words text-sm text-text-muted">{name}</p>
          <Button variant="outline" onClick={onLogout} disabled={busy}>
            <LogOut aria-hidden />
            {busy ? 'Đang đăng xuất…' : 'Đăng xuất'}
          </Button>
        </SheetContent>
      </Sheet>
    </>
  );
}
