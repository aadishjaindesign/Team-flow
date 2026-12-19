/**
 * Shared reminder and escalation rules.
 *
 * The server reconciles reminders that fell
 * due while the browser was closed and reports them as "missed" instead of
 * popping them all up. Each reminder has a deterministic key (source + offset +
 * target time), so:
 *   - a reminder is never delivered twice (key already fired), and
 *   - changing a date or snoozing produces a new key, which makes the old
 *     reminder obsolete automatically.
 *
 * The server commits notifications and fired keys together.
 */
import type { FollowUp, Note, OrganizationSettings, Query, Reminder, Task, User } from "@shared/types";
import { pushNotification } from "@shared/actions/helpers";
import type { AppData, EngineNotification } from "@shared/actions/types";
import { fmtRelativeDateTime, fmtTime } from "@shared/dates";
import { followUpDueAt, isQueryOpen, isTerminal, managersFor, superAdmins } from "@shared/domain";

export const LIVE_WINDOW_MS = 3 * 60_000;
const LOOKBACK_MS = 7 * 86_400_000;

export interface EngineInput {
  now: Date;
  tasks: Task[];
  followUps: FollowUp[];
  reminders: Reminder[];
  notes: Note[];
  queries: Query[];
  users: User[];
  orgSettings: OrganizationSettings;
  firedKeys: Record<string, string>;
  lastRunAt?: string;
}

export interface EnginePopup {
  key: string;
  followUpId: string;
  userIds: string[];
}

export interface EngineToast {
  key: string;
  userId: string;
  title: string;
  body?: string;
}

export interface EngineResult {
  notifications: EngineNotification[];
  firedKeys: string[];
  popups: EnginePopup[];
  toasts: EngineToast[];
}

type Timing = "live" | "missed" | "stale" | "future";

export function runReminderEngine(input: EngineInput): EngineResult {
  const { now, firedKeys, lastRunAt } = input;
  const nowMs = now.getTime();
  const lastMs = lastRunAt ? new Date(lastRunAt).getTime() : undefined;
  const result: EngineResult = { notifications: [], firedKeys: [], popups: [], toasts: [] };
  const firedThisRun = new Set<string>();

  const classify = (key: string, fireAtMs: number): Timing | "done" => {
    if (firedKeys[key] || firedThisRun.has(key)) return "done";
    if (fireAtMs > nowMs) return "future";
    if (fireAtMs < nowMs - LOOKBACK_MS) return "stale";
    if (fireAtMs >= nowMs - LIVE_WINDOW_MS) return "live";
    if (lastMs !== undefined && fireAtMs > lastMs) return "missed";
    return "stale";
  };

  const fire = (key: string) => {
    firedThisRun.add(key);
    result.firedKeys.push(key);
  };
  const userIds = (ids: (string | undefined)[]) => [...new Set(ids.filter(Boolean) as string[])];

  /* ------------------------------ Follow-ups ------------------------------ */
  for (const f of input.followUps) {
    if (f.status !== "pending") continue;
    const due = followUpDueAt(f);
    const dueMs = new Date(due).getTime();
    const audience =
      f.visibility === "shared" && !f.queryId ? userIds([f.ownerId, ...f.recipientIds, f.relatedUserId]) : [f.ownerId];

    // Advance reminders (relative to the planned time; not repeated after snooze).
    for (const off of f.reminders.offsets) {
      if (off === 0 || f.snoozedUntil) continue;
      const key = `fu:${f.id}:${off}:${f.scheduledAt}`;
      const t = classify(key, new Date(f.scheduledAt).getTime() - off * 60_000);
      if (t === "future" || t === "done") continue;
      fire(key);
      if (t === "live") {
        for (const u of audience)
          result.notifications.push({
            userId: u,
            type: "followup_due",
            category: "followups",
            title: `Follow-up in ${off >= 60 ? `${off / 60}h` : `${off} min`}`,
            body: `${f.title} · ${fmtTime(f.scheduledAt)}`,
            link: { kind: "followup", id: f.id },
            workspaceId: f.workspaceId,
          });
      }
    }

    // At the due time (scheduled or snoozed).
    const key = `fu:${f.id}:due:${due}`;
    const t = classify(key, dueMs);
    if (t === "future" || t === "done") continue;
    fire(key);
    if (t === "live") {
      result.popups.push({ key, followUpId: f.id, userIds: audience });
      for (const u of audience)
        result.notifications.push({
          userId: u,
          type: "followup_due",
          category: "followups",
          title: "Follow-up due now",
          body: `${f.title} · ${fmtTime(due)}`,
          link: { kind: "followup", id: f.id },
          workspaceId: f.workspaceId,
        });
    } else if (t === "missed") {
      for (const u of audience)
        result.notifications.push({
          userId: u,
          type: "followup_missed",
          category: "followups",
          title: "Missed follow-up",
          body: `${f.title} · was due ${fmtRelativeDateTime(due, now)}`,
          link: { kind: "followup", id: f.id },
          workspaceId: f.workspaceId,
        });
    }
  }

  /* --------------------------- Task deadlines ----------------------------- */
  const admins = superAdmins(input.users).map((u) => u.id);
  for (const task of input.tasks) {
    if (isTerminal(task.status) || task.archived) continue;
    const dueMs = new Date(task.dueAt).getTime();
    // A custom reminder, a zero-minute offset and the first escalation can
    // all land at the same instant. Record all keys but alert each person once.
    const alerted = new Set<string>();
    const recipientsAt = (ids: string[], at: number) =>
      ids.filter((id) => {
        const key = id + ":" + at;
        if (alerted.has(key)) return false;
        alerted.add(key);
        return true;
      });

    const points: { key: string; at: number; label: string }[] = task.reminders.offsets.map((off) => ({
      key: `task:${task.id}:${off}:${task.dueAt}`,
      at: dueMs - off * 60_000,
      label:
        off === 0
          ? "Task due now"
          : off >= 1440
            ? "Task due tomorrow"
            : `Task due in ${off >= 60 ? `${off / 60}h` : `${off} min`}`,
    }));
    for (const c of task.reminders.customAt) {
      points.push({ key: `task:${task.id}:custom:${c}`, at: new Date(c).getTime(), label: "Task reminder" });
    }
    for (const p of points) {
      const t = classify(p.key, p.at);
      if (t === "future" || t === "done") continue;
      fire(p.key);
      if (t !== "live") continue;
      for (const u of recipientsAt(task.assigneeIds, p.at))
        result.notifications.push({
          userId: u,
          type: "deadline_upcoming",
          category: "tasks",
          title: p.label,
          body: `${task.title} · due ${fmtTime(task.dueAt)}`,
          link: { kind: "task", id: task.id },
          workspaceId: task.workspaceId,
        });
    }

    /* Escalation rules for overdue tasks */
    for (const rule of input.orgSettings.escalationRules) {
      if (!rule.enabled) continue;
      const key = `esc:${task.id}:${rule.id}:${task.dueAt}`;
      const t = classify(key, dueMs + rule.afterMinutes * 60_000);
      if (t === "future" || t === "done") continue;
      fire(key);
      if (t === "stale") continue;
      let recipients: string[];
      if (rule.notify === "assignee") recipients = task.assigneeIds;
      else if (rule.notify === "manager")
        recipients = task.resolutionForQueryId ? admins : managersFor(task, input.users).map((u) => u.id);
      else recipients = admins;
      const assignees = task.assigneeIds
        .map((id) => input.users.find((u) => u.id === id)?.name)
        .filter(Boolean)
        .join(", ");
      for (const u of recipientsAt(recipients, dueMs + rule.afterMinutes * 60_000))
        result.notifications.push({
          userId: u,
          type: rule.notify === "assignee" ? "task_overdue" : "escalation",
          category: "tasks",
          title: rule.afterMinutes === 0 ? `Deadline reached: ${task.title}` : `Overdue: ${task.title}`,
          body:
            rule.notify === "assignee"
              ? `Was due ${fmtRelativeDateTime(task.dueAt, now)}`
              : `Assigned to ${assignees} · due ${fmtRelativeDateTime(task.dueAt, now)}`,
          link: { kind: "task", id: task.id },
          workspaceId: task.workspaceId,
        });
    }
  }

  /* -------------------------- Personal reminders -------------------------- */
  for (const r of input.reminders) {
    if (r.done) continue;
    const key = `rem:${r.id}:${r.at}`;
    const t = classify(key, new Date(r.at).getTime());
    if (t === "future" || t === "done") continue;
    fire(key);
    if (t === "stale") continue;
    result.notifications.push({
      userId: r.userId,
      type: "reminder",
      category: "system",
      title: t === "live" ? "Reminder" : "Missed reminder",
      body: r.title,
      link: { kind: "reminder", id: r.id },
      workspaceId: r.workspaceId,
    });
    if (t === "live")
      result.toasts.push({ key, userId: r.userId, title: r.title, body: `Reminder · ${fmtTime(r.at)}` });
  }

  for (const n of input.notes) {
    if (!n.reminderAt || n.archived) continue;
    const key = `note:${n.id}:${n.reminderAt}`;
    const t = classify(key, new Date(n.reminderAt).getTime());
    if (t === "future" || t === "done") continue;
    fire(key);
    if (t === "stale") continue;
    result.notifications.push({
      userId: n.userId,
      type: "reminder",
      category: "system",
      title: "Note reminder",
      body: n.title,
      link: { kind: "note", id: n.id },
      workspaceId: n.workspaceId,
    });
    if (t === "live") result.toasts.push({ key, userId: n.userId, title: n.title, body: "Note reminder" });
  }

  /* -------------------- Query resolution deadlines (admin) ---------------- */
  for (const q of input.queries) {
    if (!q.resolutionDeadline || !isQueryOpen(q)) continue;
    const dl = new Date(q.resolutionDeadline).getTime();
    for (const [suffix, at, title] of [
      ["60", dl - 3_600_000, `Resolution deadline in 1 hour · ${q.code}`],
      ["0", dl, `Resolution deadline reached · ${q.code}`],
    ] as const) {
      const key = `qdl:${q.id}:${suffix}:${q.resolutionDeadline}`;
      const t = classify(key, at);
      if (t === "future" || t === "done") continue;
      fire(key);
      if (t === "stale") continue;
      // Only the Super Admin is told; preview shows the code + title (authorised viewer).
      for (const u of admins)
        result.notifications.push({
          userId: u,
          type: "query_deadline",
          category: "helpdesk",
          title,
          body: q.title,
          link: { kind: "query", id: q.id },
          workspaceId: q.workspaceId,
        });
    }
  }

  return result;
}

// Keep enough keys to cover the full lookback window, including a delayed restart.
export function recordReminders(state: AppData, result: Pick<EngineResult, "notifications" | "firedKeys">, now: Date) {
  for (const notification of result.notifications) pushNotification(state, notification);
  const timestamp = now.toISOString();
  state.lastEngineRunAt = timestamp;
  for (const key of result.firedKeys) state.firedReminderKeys[key] = timestamp;
  const cutoff = now.getTime() - LOOKBACK_MS - 3 * 86_400_000;
  for (const [key, at] of Object.entries(state.firedReminderKeys)) {
    if (Date.parse(at) < cutoff) delete state.firedReminderKeys[key];
  }
}
