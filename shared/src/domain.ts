/**
 * Pure business rules shared by the store, UI and tests.
 * Keep this file free of React and store imports.
 */
import { getDay } from "date-fns";
import type { FollowUp, Query, RecurringRule, Task, TaskStatus, User } from "./types";
import { dayKey, keyToNaive, shiftKey, timeKey, zonedToISO } from "./dates";

/* --------------------------------- Tasks --------------------------------- */

export const TERMINAL_STATUSES: TaskStatus[] = ["completed", "cancelled"];
export const OPEN_STATUSES: TaskStatus[] = ["todo", "in_progress", "on_hold", "blocked", "submitted", "revision"];

export function isTerminal(status: TaskStatus) {
  return TERMINAL_STATUSES.includes(status);
}

/** Work under review or already finished is not timed; manual time can still be logged. */
export function canStartTimer(task: Pick<Task, "status">) {
  return task.status !== "submitted" && !isTerminal(task.status);
}

/** Overdue is derived, never stored: deadline passed and task not completed/cancelled. */
export function isTaskOverdue(task: Pick<Task, "dueAt" | "status">, now: Date = new Date()) {
  return !isTerminal(task.status) && new Date(task.dueAt).getTime() < now.getTime();
}

export function isDueToday(task: Pick<Task, "dueAt">, now: Date = new Date()) {
  return dayKey(task.dueAt) === dayKey(now);
}

/**
 * Progress comes from the checklist when one exists, otherwise from a manual
 * value. Completed tasks are always 100%. Never invented.
 */
export function taskProgress(task: Pick<Task, "checklist" | "manualProgress" | "status">): number {
  if (task.status === "completed") return 100;
  if (task.checklist.length > 0) {
    const done = task.checklist.filter((c) => c.done).length;
    return Math.round((done / task.checklist.length) * 100);
  }
  return Math.round(task.manualProgress ?? 0);
}

export type TransitionCheck = { ok: true } | { ok: false; reason: string; needs?: "submission" | "approval" };

/**
 * Rules for moving a task to a new status from generic controls (drag-and-drop,
 * status menu). Submissions and approvals have their own dedicated actions.
 */
export function checkTransition(
  task: Pick<Task, "status" | "approvalRequired">,
  to: TaskStatus,
  opts: { canReview: boolean; isAssignee: boolean },
): TransitionCheck {
  if (task.status === to) return { ok: false, reason: "Task already has this status." };

  if (to === "submitted") {
    return { ok: false, reason: "Add your work details to submit for review.", needs: "submission" };
  }
  if (to === "completed" && task.approvalRequired) {
    if (task.status === "submitted" && opts.canReview) {
      return { ok: false, reason: "Review the submission to approve this task.", needs: "approval" };
    }
    return {
      ok: false,
      reason: "This task requires approval. Submit it for review instead of completing it directly.",
    };
  }
  if (to === "revision") {
    if (!opts.canReview) return { ok: false, reason: "Only reviewers can request a revision." };
    if (task.status !== "submitted") return { ok: false, reason: "Only submitted work can be sent for revision." };
  }
  if (task.status === "submitted" && !opts.canReview && to !== "cancelled") {
    return { ok: false, reason: "This task is waiting for review." };
  }
  if (task.status === "completed" && task.approvalRequired && !opts.canReview) {
    return { ok: false, reason: "Approved work can only be reopened by a reviewer." };
  }
  if (to === "cancelled" && !opts.canReview) {
    return { ok: false, reason: "Only managers can cancel tasks." };
  }
  return { ok: true };
}

/* ------------------------------- Recurrence ------------------------------ */

function matchesRule(rule: RecurringRule, key: string, anchorKey: string): boolean {
  const d = keyToNaive(key);
  const dow = getDay(d);
  switch (rule.frequency) {
    case "daily":
      return true;
    case "weekdays":
      return dow >= 1 && dow <= 5;
    case "weekly":
      return dow === (rule.days?.[0] ?? getDay(keyToNaive(anchorKey)));
    case "selected_days":
      return (rule.days ?? []).includes(dow);
    case "monthly":
      return d.getDate() === keyToNaive(anchorKey).getDate();
    case "interval": {
      const n = Math.max(1, rule.intervalDays ?? 1);
      const diff = Math.round((d.getTime() - keyToNaive(anchorKey).getTime()) / 86_400_000);
      return diff > 0 && diff % n === 0;
    }
  }
}

/**
 * The next occurrence strictly after `currentISO`, keeping the time of day.
 * Returns null when the series has ended.
 */
export function nextOccurrence(rule: RecurringRule, currentISO: string): string | null {
  const anchor = dayKey(currentISO);
  const time = timeKey(currentISO);
  const endKey = rule.endDate ? dayKey(rule.endDate) : null;
  let key = anchor;
  for (let i = 0; i < 400; i++) {
    key = shiftKey(key, 1);
    if (endKey && key > endKey) return null;
    if (matchesRule(rule, key, anchor)) return zonedToISO(key, time);
  }
  return null;
}

/** Upcoming occurrence dates (for calendar previews). */
export function upcomingOccurrences(rule: RecurringRule, fromISO: string, count: number): string[] {
  const out: string[] = [];
  let cur: string | null = fromISO;
  while (out.length < count && cur) {
    cur = nextOccurrence(rule, cur);
    if (cur) out.push(cur);
  }
  return out;
}

export function describeRecurrence(rule: RecurringRule): string {
  const names = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const base = (() => {
    switch (rule.frequency) {
      case "daily":
        return "Daily";
      case "weekdays":
        return "Every weekday";
      case "weekly":
        return rule.days?.length ? `Weekly on ${names[rule.days[0]!]}` : "Weekly";
      case "monthly":
        return "Monthly";
      case "selected_days":
        return (rule.days ?? []).map((d) => names[d]).join(", ") || "Selected days";
      case "interval":
        return `Every ${rule.intervalDays ?? 1} days`;
    }
  })();
  return rule.endDate ? `${base} until ${dayKey(rule.endDate)}` : base;
}

/* ------------------------------- Follow-ups ------------------------------ */

export function followUpDueAt(f: Pick<FollowUp, "scheduledAt" | "snoozedUntil">): string {
  return f.snoozedUntil ?? f.scheduledAt;
}

export type FollowUpBucket = "overdue" | "today" | "upcoming" | "done" | "cancelled";

export function followUpBucket(f: FollowUp, now: Date = new Date()): FollowUpBucket {
  if (f.status === "done") return "done";
  if (f.status === "cancelled") return "cancelled";
  const due = new Date(followUpDueAt(f));
  if (due.getTime() < now.getTime()) return "overdue";
  if (dayKey(due) === dayKey(now)) return "today";
  return "upcoming";
}

/* ------------------------------- Help desk ------------------------------- */

export function isQueryOpen(q: Pick<Query, "status">) {
  return q.status !== "resolved" && q.status !== "archived";
}

export function isQueryUnanswered(q: Pick<Query, "status" | "firstResponseAt">) {
  return isQueryOpen(q) && !q.firstResponseAt;
}

export function nextQueryCode(existing: number): string {
  return `Q-${(1000 + existing + 1).toString()}`;
}

/* --------------------------------- Users --------------------------------- */

export function managersFor(task: Pick<Task, "departmentId" | "workspaceId">, users: User[]): User[] {
  return users.filter(
    (u) =>
      u.status === "active" &&
      u.role === "manager" &&
      u.managedDepartmentIds.includes(task.departmentId) &&
      u.workspaceIds.includes(task.workspaceId),
  );
}

export function superAdmins(users: User[]): User[] {
  return users.filter((u) => u.role === "super_admin" && u.status === "active");
}

/** Extract @mentions by matching first names of known users. */
export function parseMentions(body: string, users: User[]): string[] {
  const found = new Set<string>();
  const re = /@([A-Za-z]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(body))) {
    const name = m[1]!.toLowerCase();
    const u = users.find((x) => x.name.split(" ")[0]!.toLowerCase() === name);
    if (u) found.add(u.id);
  }
  return [...found];
}
