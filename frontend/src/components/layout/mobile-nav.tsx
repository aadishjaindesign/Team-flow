"use client";

import {
  BarChart3,
  Bell,
  CalendarDays,
  CheckSquare,
  FolderKanban,
  Home,
  Inbox,
  MessageSquareLock,
  MoreHorizontal,
  Plus,
  Settings,
  StickyNote,
  Timer,
  UserCircle2,
  Users,
  type AppIcon,
} from "@/components/ui/icons";
import { PanelLink as Link } from "@/lib/panel-navigation";
import { usePanelPathname, usePanelRouter } from "@/lib/panel-navigation";
import { useState } from "react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/overlay";
import { useNavCounts } from "@/features/layout/use-nav-counts";
import { cn } from "@/lib/utils";
import { canAccessPage, isSuperAdmin } from "@shared/permissions";
import { signOut, useCurrentUser } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import { useQuickActions } from "./topbar";

function Tab({
  href,
  icon: Icon,
  label,
  active,
  count,
}: {
  href: string;
  icon: AppIcon;
  label: string;
  active: boolean;
  count?: number;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium",
        active ? "text-brand" : "text-fg-3",
      )}
    >
      <Icon className="size-[22px]" strokeWidth={active ? 2.2 : 1.8} />
      {label}
      {!!count && (
        <span className="absolute left-1/2 top-0.5 ml-2 min-w-4 rounded-full bg-brand px-1 text-center text-[10px] font-semibold leading-4 text-white">
          {count}
        </span>
      )}
    </Link>
  );
}

export function MobileNav() {
  const pathname = usePanelPathname();
  const router = usePanelRouter();
  const me = useCurrentUser();
  const counts = useNavCounts();
  const actions = useQuickActions();
  const openQueryForm = useUI((s) => s.openQueryForm);
  const [createOpen, setCreateOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const admin = isSuperAdmin(me);
  const tasksHref = canAccessPage(me, "tasks") ? "/tasks" : "/my-tasks";

  const more: { href: string; label: string; icon: AppIcon; count?: number; show: boolean }[] = [
    {
      href: "/help-desk",
      label: admin ? "Private Help Desk" : "Ask Admin · My Queries",
      icon: MessageSquareLock,
      count: counts["help-desk"],
      show: true,
    },
    { href: "/my-tasks", label: "My Tasks", icon: CheckSquare, show: tasksHref !== "/my-tasks" },
    { href: "/calendar", label: "Calendar", icon: CalendarDays, show: true },
    { href: "/projects", label: "Projects", icon: FolderKanban, show: true },
    {
      href: "/approvals",
      label: "Approvals",
      icon: Inbox,
      count: counts.approvals,
      show: canAccessPage(me, "approvals"),
    },
    { href: "/team", label: "Team Members", icon: Users, show: canAccessPage(me, "team") },
    { href: "/notifications", label: "Notifications", icon: Bell, count: counts.notifications, show: true },
    { href: "/notes", label: "Notes & Reminders", icon: StickyNote, show: true },
    { href: "/reports", label: "Reports", icon: BarChart3, show: canAccessPage(me, "reports") },
    { href: `/team?member=${me.id}`, label: "My Profile", icon: UserCircle2, show: true },
    { href: "/settings", label: "Settings", icon: Settings, show: true },
  ];

  return (
    <>
      <nav
        className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-[color-mix(in_srgb,var(--surface)_94%,transparent)] backdrop-blur-md lg:hidden"
        aria-label="Mobile navigation"
      >
        <div className="flex h-16 items-stretch px-1">
          <Tab href="/dashboard" icon={Home} label="Home" active={pathname === "/dashboard"} />
          <Tab
            href={tasksHref}
            icon={CheckSquare}
            label="Tasks"
            active={pathname === tasksHref}
            count={counts["my-tasks"]}
          />
          <div className="flex flex-1 items-center justify-center">
            <button
              onClick={() => setCreateOpen(true)}
              className="flex size-12 items-center justify-center rounded-2xl bg-brand text-white shadow-[0_6px_16px_-4px_rgba(229,30,37,0.5)] active:scale-95"
              aria-label="Create"
            >
              <Plus className="size-6" strokeWidth={2.4} />
            </button>
          </div>
          <Tab
            href="/follow-ups"
            icon={Timer}
            label="Follow-Ups"
            active={pathname === "/follow-ups"}
            count={counts["follow-ups"]}
          />
          <button
            onClick={() => setMoreOpen(true)}
            className={cn(
              "flex flex-1 flex-col items-center justify-center gap-0.5 py-1.5 text-[11px] font-medium",
              moreOpen ? "text-brand" : "text-fg-3",
            )}
          >
            <MoreHorizontal className="size-[22px]" />
            More
          </button>
        </div>
      </nav>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Create</DialogTitle>
            <DialogDescription>What would you like to add?</DialogDescription>
          </DialogHeader>
          <DialogBody className="pb-6">
            {!admin && (
              <button
                onClick={() => {
                  setCreateOpen(false);
                  openQueryForm();
                }}
                className="mb-3 flex w-full items-center gap-3 rounded-[14px] border border-brand/30 bg-brand-soft p-4 text-left"
              >
                <MessageSquareLock className="size-6 text-brand" />
                <span>
                  <span className="block text-[15px] font-medium text-brand">Ask Admin</span>
                  <span className="text-xs text-fg-2">Private query, only the Super Admin sees it</span>
                </span>
              </button>
            )}
            <div className="grid grid-cols-2 gap-2">
              {actions
                .filter((a) => a.key !== "query")
                .map((a) => (
                  <button
                    key={a.key}
                    onClick={() => {
                      setCreateOpen(false);
                      a.run();
                    }}
                    className="flex min-h-[88px] flex-col items-start justify-between gap-2 rounded-[14px] border border-line p-3.5 text-left active:bg-hover"
                  >
                    <a.icon className="size-5 text-fg-2" />
                    <span className="text-sm font-medium">{a.label}</span>
                  </button>
                ))}
            </div>
          </DialogBody>
        </DialogContent>
      </Dialog>

      <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>More</DialogTitle>
          </DialogHeader>
          <DialogBody className="pb-6">
            <ul className="flex flex-col">
              {more
                .filter((m) => m.show)
                .map((m) => (
                  <li key={m.href}>
                    <button
                      onClick={() => {
                        setMoreOpen(false);
                        router.push(m.href);
                      }}
                      className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left text-[15px] active:bg-hover"
                    >
                      <m.icon className="size-5 text-fg-2" />
                      <span className="flex-1">{m.label}</span>
                      {!!m.count && (
                        <span className="rounded-full bg-brand px-2 text-xs font-semibold leading-5 text-white">
                          {m.count}
                        </span>
                      )}
                    </button>
                  </li>
                ))}
            </ul>
            <button
              onClick={() => void signOut()}
              className="w-full rounded-lg bg-hover py-3 text-sm font-medium text-brand"
            >
              Sign out
            </button>
          </DialogBody>
        </DialogContent>
      </Dialog>
    </>
  );
}
