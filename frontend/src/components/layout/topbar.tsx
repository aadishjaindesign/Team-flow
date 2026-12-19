"use client";

import {
  Bell,
  Building2,
  ChevronDown,
  FolderPlus,
  ListPlus,
  Monitor,
  Moon,
  NotebookPen,
  Plus,
  Search,
  Sun,
  Timer,
  AlarmClock,
  MessageSquareLock,
} from "@/components/ui/icons";
import { PanelLink as Link } from "@/lib/panel-navigation";
import { usePanelRouter } from "@/lib/panel-navigation";
import { LogoMark } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { Avatar, Kbd } from "@/components/ui/display";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Tooltip,
} from "@/components/ui/overlay";
import { useState } from "react";
import { NotificationItem } from "@/features/notifications/notification-item";
import { useMyNotifications, useNow } from "@/hooks/use-data";
import { PushHint } from "@/features/notifications/push-toggle";
import { Connection } from "@/features/session/connection";
import { WORKSPACES } from "@shared/config/organization";
import { fmtDate, greeting } from "@shared/dates";

import { hasPermission, isSuperAdmin } from "@shared/permissions";
import { useAppStore, useCurrentUser, useUserSettings } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import type { AppIcon } from "@/components/ui/icons";
import type { ThemePreference, WorkspaceScope } from "@shared/types";

export function WorkspaceSwitcher({ compact }: { compact?: boolean }) {
  const me = useCurrentUser();
  const scope = useAppStore((s) => s.workspace);
  const setWorkspace = useAppStore((s) => s.setWorkspace);
  const options: { value: WorkspaceScope; label: string; short: string }[] = [
    ...WORKSPACES.filter((w) => me.workspaceIds.includes(w.id)).map((w) => ({
      value: w.id as WorkspaceScope,
      label: w.name,
      short: w.shortName,
    })),
  ];
  if (me.workspaceIds.length > 1) options.unshift({ value: "all", label: "All Workspaces", short: "All" });
  const current = options.find((o) => o.value === scope) ?? options[0]!;
  if (options.length === 1)
    return (
      <span className="flex h-9 items-center gap-2 rounded-[10px] px-2 text-sm font-medium text-fg">
        <Building2 className="size-4 text-fg-3" /> {compact ? current.short : current.label}
      </span>
    );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className="flex h-9 items-center gap-2 rounded-[10px] border border-line bg-surface px-2.5 text-sm font-medium text-fg shadow-card transition-colors hover:bg-hover"
          aria-label="Switch workspace"
        >
          <span className="flex size-5 items-center justify-center rounded-md bg-ink text-[10px] font-semibold text-ink-fg">
            {current.short.slice(0, 2)}
          </span>
          {!compact && <span className="max-w-[140px] truncate">{current.label}</span>}
          <ChevronDown className="size-3.5 text-fg-3" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuLabel>Workspace</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={scope} onValueChange={(v) => setWorkspace(v as WorkspaceScope)}>
          {options.map((o) => (
            <DropdownMenuRadioItem key={o.value} value={o.value}>
              <span className="flex size-5 items-center justify-center rounded-md bg-hover text-[10px] font-semibold text-fg-2">
                {o.short.slice(0, 2)}
              </span>
              {o.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export interface QuickAction {
  key: string;
  label: string;
  description: string;
  icon: AppIcon;
  run: () => void;
}

export function useQuickActions(): QuickAction[] {
  const me = useCurrentUser();
  const ui = useUI.getState();
  const actions: QuickAction[] = [];
  if (hasPermission(me, "task.create"))
    actions.push({
      key: "task",
      label: "Create Task",
      description: "Assign work with a deadline",
      icon: ListPlus,
      run: () => ui.openTaskForm(),
    });
  if (hasPermission(me, "followup.create"))
    actions.push({
      key: "followup",
      label: "Add Follow-Up",
      description: "Exact date & time check-in",
      icon: Timer,
      run: () => ui.openFollowUpForm(),
    });
  actions.push({
    key: "reminder",
    label: "Set Reminder",
    description: "Personal reminder for yourself",
    icon: AlarmClock,
    run: () => ui.openReminderForm(),
  });
  actions.push({
    key: "note",
    label: "Add Note",
    description: "Private quick note",
    icon: NotebookPen,
    run: () => ui.openNoteForm(),
  });
  if (!isSuperAdmin(me) && hasPermission(me, "query.submit"))
    actions.push({
      key: "query",
      label: "Submit Query",
      description: "Ask the Super Admin privately",
      icon: MessageSquareLock,
      run: () => ui.openQueryForm(),
    });
  if (hasPermission(me, "project.create"))
    actions.push({
      key: "project",
      label: "Create Project",
      description: "Group related tasks",
      icon: FolderPlus,
      run: () => ui.openProjectForm(),
    });
  return actions;
}

function QuickCreateMenu() {
  const actions = useQuickActions();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="primary" className="h-9 pl-3 pr-3.5">
          <Plus className="!size-[18px]" strokeWidth={2.4} />
          <span className="hidden sm:inline">Create</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-72">
        <DropdownMenuLabel>Quick create</DropdownMenuLabel>
        {actions.map((a) => (
          <DropdownMenuItem key={a.key} onSelect={a.run} className="py-2">
            <span className="flex size-8 items-center justify-center rounded-[9px] bg-hover">
              <a.icon />
            </span>
            <span className="flex flex-col">
              <span>{a.label}</span>
              <span className="text-xs text-fg-3">{a.description}</span>
            </span>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const notifications = useMyNotifications();
  const markAll = useAppStore((s) => s.markAllNotificationsRead);
  const unread = notifications.filter((n) => !n.read).length;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip content="Notifications">
        <PopoverTrigger asChild>
          <button
            className="relative flex size-9 items-center justify-center rounded-[10px] text-fg-2 transition-colors hover:bg-hover hover:text-fg"
            aria-label={`Notifications, ${unread} unread`}
          >
            <Bell className="size-[19px]" />
            {unread > 0 && (
              <span className="absolute right-1 top-1 flex min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] font-semibold leading-4 text-white ring-2 ring-surface">
                {unread > 9 ? "9+" : unread}
              </span>
            )}
          </button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent align="end" className="w-[min(92vw,380px)] p-0">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <p className="text-[15px] font-medium">Notifications</p>
          <button
            className="text-xs font-medium text-brand hover:underline disabled:opacity-40"
            disabled={!unread}
            onClick={() => markAll()}
          >
            Mark all as read
          </button>
        </div>
        <PushHint />
        <div className="scrollbar-thin max-h-[420px] overflow-y-auto p-1.5">
          {notifications.length === 0 ? (
            <p className="py-10 text-center text-sm text-fg-3">You&apos;re all caught up.</p>
          ) : (
            notifications
              .slice(0, 8)
              .map((n) => <NotificationItem key={n.id} n={n} compact onOpen={() => setOpen(false)} />)
          )}
        </div>
        <div className="border-t border-line p-2">
          <Link
            href="/notifications"
            onClick={() => setOpen(false)}
            className="block rounded-lg py-2 text-center text-[13px] font-medium text-fg-2 hover:bg-hover hover:text-fg"
          >
            Open notification centre
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function ThemeToggle() {
  const settings = useUserSettings();
  const update = useAppStore((s) => s.updateUserSettings);
  const Icon = settings.theme === "dark" ? Moon : settings.theme === "system" ? Monitor : Sun;
  return (
    <DropdownMenu>
      <Tooltip content="Theme">
        <DropdownMenuTrigger asChild>
          <button
            className="flex size-9 items-center justify-center rounded-[10px] text-fg-2 transition-colors hover:bg-hover hover:text-fg"
            aria-label="Change theme"
          >
            <Icon className="size-[19px]" />
          </button>
        </DropdownMenuTrigger>
      </Tooltip>
      <DropdownMenuContent className="w-44">
        <DropdownMenuRadioGroup value={settings.theme} onValueChange={(v) => update({ theme: v as ThemePreference })}>
          <DropdownMenuRadioItem value="light">
            <Sun /> Light
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">
            <Moon /> Dark
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system">
            <Monitor /> System
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function SearchButton({ compact }: { compact?: boolean }) {
  const setSearchOpen = useUI((s) => s.setSearchOpen);
  if (compact)
    return (
      <button
        onClick={() => setSearchOpen(true)}
        className="flex size-9 items-center justify-center rounded-[10px] text-fg-2 hover:bg-hover"
        aria-label="Search"
      >
        <Search className="size-[19px]" />
      </button>
    );
  return (
    <button
      onClick={() => setSearchOpen(true)}
      className="flex h-9 w-full max-w-[340px] items-center gap-2 rounded-[10px] border border-line bg-surface px-3 text-[13px] text-fg-3 shadow-card transition-colors hover:border-line-strong"
      aria-label="Search (Ctrl K)"
    >
      <Search className="size-4" />
      <span className="flex-1 text-left">Search tasks, people, queries…</span>
      <span className="flex items-center gap-0.5">
        <Kbd>Ctrl</Kbd>
        <Kbd>K</Kbd>
      </span>
    </button>
  );
}

export function Topbar() {
  const me = useCurrentUser();
  const now = useNow(60_000);
  const router = usePanelRouter();
  return (
    <>
      {/* Desktop */}
      <header className="sticky top-0 z-30 hidden h-16 shrink-0 items-center gap-3 border-b border-line bg-[color-mix(in_srgb,var(--bg)_82%,transparent)] px-6 backdrop-blur-md lg:flex">
        <WorkspaceSwitcher />
        <div className="hidden min-w-0 flex-col leading-tight xl:flex">
          <span className="truncate text-sm font-medium text-fg">
            {greeting(now)}, {me.name}
          </span>
          <span className="text-xs text-fg-3">{fmtDate(now, "long")}</span>
        </div>
        <div className="flex flex-1 justify-center px-2">
          <SearchButton />
        </div>
        <div className="flex items-center gap-1.5">
          <Connection />
          <QuickCreateMenu />
          <NotificationBell />
          <ThemeToggle />
          <Tooltip content="My profile">
            <button
              onClick={() => router.push(`/team?member=${me.id}`)}
              className="ml-1 rounded-full"
              aria-label="My profile"
            >
              <Avatar user={me} size={34} />
            </button>
          </Tooltip>
        </div>
      </header>

      {/* Mobile */}
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-line bg-[color-mix(in_srgb,var(--bg)_88%,transparent)] px-4 backdrop-blur-md lg:hidden">
        <Link href="/dashboard" aria-label="TeamFlow home">
          <LogoMark size={30} />
        </Link>
        <WorkspaceSwitcher compact />
        <div className="flex-1" />
        <Connection />
        <SearchButton compact />
        <NotificationBell />
      </header>
    </>
  );
}
