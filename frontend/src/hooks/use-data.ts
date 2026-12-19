"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  activeGrantFor,
  canViewFollowUp,
  canViewProject,
  canViewQuery,
  canViewTask,
  inScope,
  isSuperAdmin,
  scopeWorkspaces,
  sharedQueryView,
  type SharedQueryView,
} from "@shared/permissions";
import { useAppStore, useCurrentUser } from "@/stores/app-store";
import { pendingByTask, userIndex } from "@/lib/indexes";
import type { User } from "@shared/types";

/** Ticking clock so overdue/due states update live. */
export function useNow(intervalMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

export const useIsDesktop = () => useMediaQuery("(min-width: 1024px)");

export function useUsersMap(): Record<string, User> {
  return useAppStore((s) => userIndex(s.users));
}

export function usePendingCount(taskId: string) {
  return useAppStore((s) => pendingByTask(s.followUps).get(taskId) ?? 0);
}

/** Users visible in the current workspace scope (for avatars, pickers, filters). */
export function useScopedUsers(): User[] {
  const me = useCurrentUser();
  const users = useAppStore((s) => s.users);
  const scope = useAppStore((s) => s.workspace);
  return useMemo(() => {
    const ws = scopeWorkspaces(me, scope);
    return users.filter((u) => u.workspaceIds.some((w) => ws.includes(w)));
  }, [users, me, scope]);
}

/** Tasks the current user may see, filtered to the selected workspace. */
export function useVisibleTasks(opts: { includeArchived?: boolean } = {}) {
  const me = useCurrentUser();
  const tasks = useAppStore((s) => s.tasks);
  const scope = useAppStore((s) => s.workspace);
  return useMemo(
    () => tasks.filter((t) => (opts.includeArchived || !t.archived) && inScope(t, me, scope) && canViewTask(me, t)),
    [tasks, me, scope, opts.includeArchived],
  );
}

/** Only tasks assigned to the current user. */
export function useMyTasks() {
  const me = useCurrentUser();
  const tasks = useVisibleTasks();
  return useMemo(() => tasks.filter((t) => t.assigneeIds.includes(me.id)), [tasks, me.id]);
}

export function useVisibleFollowUps() {
  const me = useCurrentUser();
  const followUps = useAppStore((s) => s.followUps);
  const tasks = useAppStore((s) => s.tasks);
  const scope = useAppStore((s) => s.workspace);
  return useMemo(
    () => followUps.filter((f) => inScope(f, me, scope) && canViewFollowUp(me, f, tasks)),
    [followUps, tasks, me, scope],
  );
}

/** Full-access queries: Super Admin sees all; everyone else only their own. */
export function useVisibleQueries() {
  const me = useCurrentUser();
  const queries = useAppStore((s) => s.queries);
  const scope = useAppStore((s) => s.workspace);
  return useMemo(
    () => queries.filter((q) => canViewQuery(me, q) && (isSuperAdmin(me) ? inScope(q, me, scope) : true)),
    [queries, me, scope],
  );
}

/** Redacted queries explicitly shared with the current (non-admin) user. */
export function useSharedQueries(): SharedQueryView[] {
  const me = useCurrentUser();
  const queries = useAppStore((s) => s.queries);
  return useMemo(() => {
    if (isSuperAdmin(me)) return [];
    const out: SharedQueryView[] = [];
    for (const q of queries) {
      if (q.employeeId === me.id) continue;
      const g = activeGrantFor(me, q);
      if (g) out.push(sharedQueryView(q, g));
    }
    return out;
  }, [queries, me]);
}

export function useVisibleProjects() {
  const me = useCurrentUser();
  const projects = useAppStore((s) => s.projects);
  const tasks = useAppStore((s) => s.tasks);
  const scope = useAppStore((s) => s.workspace);
  return useMemo(
    () => projects.filter((p) => inScope(p, me, scope) && canViewProject(me, p, tasks)),
    [projects, tasks, me, scope],
  );
}

export function useMyNotifications() {
  const id = useAppStore((s) => s.currentUserId);
  const all = useAppStore((s) => s.notifications);
  return useMemo(() => all.filter((n) => n.userId === id), [all, id]);
}

export function useMyNotes() {
  const id = useAppStore((s) => s.currentUserId);
  const notes = useAppStore((s) => s.notes);
  return useMemo(() => notes.filter((n) => n.userId === id), [notes, id]);
}

export function useMyReminders() {
  const id = useAppStore((s) => s.currentUserId);
  const reminders = useAppStore((s) => s.reminders);
  return useMemo(() => reminders.filter((r) => r.userId === id), [reminders, id]);
}

/** Running timer entry for the current user, if any. */
export function useRunningTimer() {
  const id = useAppStore((s) => s.currentUserId);
  const entries = useAppStore((s) => s.timeEntries);
  return useMemo(() => entries.find((e) => e.userId === id && !e.endedAt), [entries, id]);
}
