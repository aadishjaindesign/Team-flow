"use client";

import { ChevronsLeft, ChevronsRight, LogOut, MessageSquareLock, UserCircle2, Settings } from "@/components/ui/icons";
import { PanelLink as Link } from "@/lib/panel-navigation";
import { usePanelPathname, usePanelRouter } from "@/lib/panel-navigation";
import { Logo } from "@/components/shared/logo";
import { Avatar } from "@/components/ui/display";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Tooltip,
} from "@/components/ui/overlay";
import { useNavCounts } from "@/features/layout/use-nav-counts";
import { ROLES } from "@shared/constants";
import { NAV_GROUPS } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { canAccessPage, isSuperAdmin } from "@shared/permissions";
import { signOut, useAppStore, useCurrentUser } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";

export function Sidebar() {
  const pathname = usePanelPathname();
  const router = usePanelRouter();
  const me = useCurrentUser();
  const collapsed = useAppStore((s) => s.sidebarCollapsed);
  const toggle = useAppStore((s) => s.toggleSidebar);
  const logo = useAppStore((s) => s.orgSettings.organization.logoDataUrl);
  const counts = useNavCounts();
  const openQueryForm = useUI((s) => s.openQueryForm);
  const admin = isSuperAdmin(me);

  return (
    <aside
      className={cn(
        "bg-sidebar relative hidden shrink-0 flex-col border-r border-line transition-[width] duration-200 ease-out lg:flex",
        collapsed ? "w-[76px]" : "w-[256px]",
      )}
      aria-label="Main navigation"
    >
      <div className={cn("flex h-16 items-center", collapsed ? "justify-center px-2" : "justify-between px-5")}>
        <Link href="/dashboard" aria-label="TeamFlow home">
          <Logo collapsed={collapsed} logoDataUrl={logo} />
        </Link>
        {!collapsed && (
          <Tooltip content="Collapse sidebar">
            <button
              onClick={toggle}
              className="rounded-lg p-1.5 text-fg-3 hover:bg-hover hover:text-fg"
              aria-label="Collapse sidebar"
            >
              <ChevronsLeft className="size-[18px]" />
            </button>
          </Tooltip>
        )}
      </div>
      {collapsed && (
        <Tooltip content="Expand sidebar" side="right">
          <button
            onClick={toggle}
            className="mx-auto mb-2 rounded-lg p-1.5 text-fg-3 hover:bg-hover hover:text-fg"
            aria-label="Expand sidebar"
          >
            <ChevronsRight className="size-[18px]" />
          </button>
        </Tooltip>
      )}

      <nav className="scrollbar-thin flex-1 overflow-y-auto px-3 pb-3">
        {NAV_GROUPS.map((group) => {
          const items = group.items.filter((i) => canAccessPage(me, i.key));
          if (!items.length) return null;
          return (
            <div key={group.label} className="mb-4">
              {!collapsed ? (
                <p className="px-3 pb-1.5 pt-1 text-[11px] font-medium uppercase tracking-[0.06em] text-fg-3">
                  {group.label}
                </p>
              ) : (
                <div className="mx-3 mb-2 h-px bg-line" />
              )}
              <ul className="flex flex-col gap-0.5">
                {items.map((item) => {
                  const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                  const count = counts[item.key];
                  const label = !admin && item.employeeLabel ? item.employeeLabel : item.label;
                  const Icon = item.icon;
                  return (
                    <li key={item.key}>
                      <Tooltip content={label} side="right" disabled={!collapsed}>
                        <Link
                          href={item.href}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "group relative flex h-10 items-center gap-3 rounded-[10px] text-sm transition-colors duration-150",
                            collapsed ? "justify-center px-0" : "px-3",
                            active
                              ? "bg-surface font-medium text-fg shadow-card ring-1 ring-line"
                              : "text-fg-2 hover:bg-[color-mix(in_srgb,var(--fg)_5%,transparent)] hover:text-fg",
                          )}
                        >
                          <Icon
                            className={cn(
                              "size-[19px] shrink-0",
                              active ? "text-brand" : "text-fg-3 group-hover:text-fg-2",
                            )}
                            strokeWidth={active ? 2.2 : 1.9}
                          />
                          {!collapsed && <span className="flex-1 truncate">{label}</span>}
                          {!!count && (
                            <span
                              className={cn(
                                "rounded-full text-[11px] font-semibold tabular-nums",
                                collapsed
                                  ? "absolute right-1.5 top-1 min-w-4 bg-brand px-1 leading-4 text-white"
                                  : active
                                    ? "min-w-5 bg-brand px-1.5 text-center leading-5 text-white"
                                    : "min-w-5 bg-brand-soft px-1.5 text-center leading-5 text-brand",
                              )}
                              aria-label={`${count} pending`}
                            >
                              {count}
                            </span>
                          )}
                        </Link>
                      </Tooltip>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}

        {!admin && (
          <div className={cn("mt-2", collapsed ? "flex justify-center" : "px-1")}>
            <Tooltip content="Ask Admin privately" side="right" disabled={!collapsed}>
              <button
                onClick={() => openQueryForm()}
                className={cn(
                  "flex items-center gap-2.5 rounded-[12px] border border-dashed border-brand/40 bg-brand-soft/60 text-sm font-medium text-brand transition-colors hover:bg-brand-soft",
                  collapsed ? "size-10 justify-center" : "w-full px-3 py-2.5",
                )}
              >
                <MessageSquareLock className="size-[18px]" />
                {!collapsed && (
                  <span className="flex flex-col items-start leading-tight">
                    Ask Admin
                    <span className="text-[11px] font-normal text-fg-2">Private & confidential</span>
                  </span>
                )}
              </button>
            </Tooltip>
          </div>
        )}
      </nav>

      <div className="border-t border-line p-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              className={cn(
                "flex w-full items-center gap-3 rounded-[12px] p-2 text-left transition-colors hover:bg-[color-mix(in_srgb,var(--fg)_5%,transparent)]",
                collapsed && "justify-center",
              )}
              aria-label="Profile menu"
            >
              <Avatar user={me} size={36} />
              {!collapsed && (
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-fg">{me.name}</span>
                  <span className="block truncate text-xs text-fg-3">
                    {ROLES.find((r) => r.key === me.role)?.label}
                  </span>
                </span>
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-60">
            <DropdownMenuLabel>{me.title}</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => router.push(`/team?member=${me.id}`)}>
              <UserCircle2 /> My profile
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => router.push("/settings")}>
              <Settings /> Settings
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => void signOut()}>
              <LogOut /> Logout
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </aside>
  );
}
