"use client";

import { Command } from "cmdk";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  FolderKanban,
  ListTodo,
  MessageSquareLock,
  Search,
  StickyNote,
  Timer,
  User,
  CornerDownLeft,
} from "@/components/ui/icons";
import { usePanelRouter } from "@/lib/panel-navigation";
import { useEffect, useMemo, useState } from "react";
import { Avatar } from "@/components/ui/display";
import {
  useMyNotes,
  useScopedUsers,
  useSharedQueries,
  useVisibleFollowUps,
  useVisibleProjects,
  useVisibleQueries,
  useVisibleTasks,
} from "@/hooks/use-data";
import { NAV_GROUPS } from "@/lib/nav";
import { fmtRelativeDateTime } from "@shared/dates";
import { canAccessPage, canViewUserProfile } from "@shared/permissions";
import { useCurrentUser } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";

const itemCls =
  "flex cursor-pointer items-center gap-3 rounded-[10px] px-3 py-2 text-sm text-fg aria-selected:bg-hover [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-fg-3";
const groupCls =
  "[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wide [&_[cmdk-group-heading]]:text-fg-3";

/**
 * Command-menu search. Every result list comes from the permission-filtered
 * hooks, so private queries never appear for unauthorised users.
 */
export function SearchCommand() {
  const open = useUI((s) => s.searchOpen);
  const setOpen = useUI((s) => s.setSearchOpen);
  const { openTask, openFollowUp } = useUI.getState();
  const router = usePanelRouter();
  const me = useCurrentUser();
  const tasks = useVisibleTasks();
  const followUps = useVisibleFollowUps();
  const projects = useVisibleProjects();
  const notes = useMyNotes();
  const queries = useVisibleQueries();
  const shared = useSharedQueries();
  const people = useScopedUsers().filter((u) => canViewUserProfile(me, u));
  const [q, setQ] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen(!useUI.getState().searchOpen);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setOpen]);

  const go = (fn: () => void) => {
    setOpen(false);
    setQ("");
    fn();
  };
  const pages = useMemo(() => NAV_GROUPS.flatMap((g) => g.items).filter((i) => canAccessPage(me, i.key)), [me]);
  const limit = q ? 8 : 4;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[2px]" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-[10vh] z-50 w-[calc(100vw-24px)] max-w-[620px] -translate-x-1/2 animate-in overflow-hidden rounded-[18px] border border-line bg-surface shadow-pop"
        >
          <DialogPrimitive.Title className="sr-only">Search</DialogPrimitive.Title>
          <Command label="Global search" shouldFilter loop>
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search className="size-[18px] text-fg-3" />
              <Command.Input
                value={q}
                onValueChange={setQ}
                autoFocus
                placeholder="Search tasks, people, follow-ups, projects, notes…"
                className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-fg-3"
              />
              <kbd className="rounded-md border border-line px-1.5 text-[11px] text-fg-3">Esc</kbd>
            </div>
            <Command.List className="scrollbar-thin max-h-[60vh] overflow-y-auto p-2">
              <Command.Empty className="py-10 text-center text-sm text-fg-3">
                No matching results you have access to.
              </Command.Empty>

              <Command.Group heading="Tasks" className={groupCls}>
                {tasks.slice(0, q ? 50 : limit).map((t) => (
                  <Command.Item
                    key={t.id}
                    value={`task ${t.title} ${t.id}`}
                    onSelect={() => go(() => openTask(t.id))}
                    className={itemCls}
                  >
                    <ListTodo />
                    <span className="flex-1 truncate">{t.title}</span>
                    <span className="text-xs text-fg-3">{fmtRelativeDateTime(t.dueAt)}</span>
                  </Command.Item>
                ))}
              </Command.Group>

              <Command.Group heading="Follow-ups" className={groupCls}>
                {followUps.slice(0, q ? 50 : limit).map((f) => (
                  <Command.Item
                    key={f.id}
                    value={`followup ${f.title} ${f.id}`}
                    onSelect={() => go(() => openFollowUp(f.id))}
                    className={itemCls}
                  >
                    <Timer />
                    <span className="flex-1 truncate">{f.title}</span>
                    <span className="text-xs text-fg-3">{fmtRelativeDateTime(f.snoozedUntil ?? f.scheduledAt)}</span>
                  </Command.Item>
                ))}
              </Command.Group>

              {people.length > 1 && (
                <Command.Group heading="People" className={groupCls}>
                  {people.slice(0, q ? 50 : limit).map((u) => (
                    <Command.Item
                      key={u.id}
                      value={`person ${u.name} ${u.title}`}
                      onSelect={() => go(() => router.push(`/team?member=${u.id}`))}
                      className={itemCls}
                    >
                      <Avatar user={u} size={22} />
                      <span className="flex-1">{u.name}</span>
                      <span className="text-xs text-fg-3">{u.title}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}

              <Command.Group heading="Projects" className={groupCls}>
                {projects.slice(0, q ? 50 : limit).map((p) => (
                  <Command.Item
                    key={p.id}
                    value={`project ${p.name}`}
                    onSelect={() => go(() => router.push(`/projects?id=${p.id}`))}
                    className={itemCls}
                  >
                    <FolderKanban />
                    <span className="flex-1 truncate">{p.name}</span>
                  </Command.Item>
                ))}
              </Command.Group>

              <Command.Group heading="My notes" className={groupCls}>
                {notes.slice(0, q ? 50 : limit).map((n) => (
                  <Command.Item
                    key={n.id}
                    value={`note ${n.title} ${n.body}`}
                    onSelect={() => go(() => router.push(`/notes?focus=${n.id}`))}
                    className={itemCls}
                  >
                    <StickyNote />
                    <span className="flex-1 truncate">{n.title}</span>
                  </Command.Item>
                ))}
              </Command.Group>

              {(queries.length > 0 || shared.length > 0) && (
                <Command.Group
                  heading={me.role === "super_admin" ? "Private queries" : "My queries"}
                  className={groupCls}
                >
                  {queries.slice(0, q ? 50 : limit).map((x) => (
                    <Command.Item
                      key={x.id}
                      value={`query ${x.code} ${x.title}`}
                      onSelect={() => go(() => router.push(`/help-desk?q=${x.id}`))}
                      className={itemCls}
                    >
                      <MessageSquareLock />
                      <span className="flex-1 truncate">{x.title}</span>
                      <span className="text-xs text-fg-3">{x.code}</span>
                    </Command.Item>
                  ))}
                  {shared.slice(0, limit).map((x) => (
                    <Command.Item
                      key={x.grantId}
                      value={`shared ${x.code} ${x.title ?? ""}`}
                      onSelect={() => go(() => router.push(`/help-desk?shared=${x.queryId}`))}
                      className={itemCls}
                    >
                      <MessageSquareLock />
                      <span className="flex-1 truncate">{x.title ?? "Shared help desk item"}</span>
                      <span className="text-xs text-fg-3">{x.code} · shared</span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}

              <Command.Group heading="Go to" className={groupCls}>
                {pages.map((p) => (
                  <Command.Item
                    key={p.key}
                    value={`page ${p.label}`}
                    onSelect={() => go(() => router.push(p.href))}
                    className={itemCls}
                  >
                    <p.icon />
                    <span className="flex-1">{p.label}</span>
                    <CornerDownLeft className="opacity-0 group-aria-selected:opacity-100" />
                  </Command.Item>
                ))}
                <Command.Item
                  value="page my profile"
                  onSelect={() => go(() => router.push(`/team?member=${me.id}`))}
                  className={itemCls}
                >
                  <User />
                  <span>My profile</span>
                </Command.Item>
              </Command.Group>
            </Command.List>
          </Command>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
