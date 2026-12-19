import { fmtRelativeDateTime } from "../dates";
import { followUpDueAt, nextOccurrence } from "../domain";
import { uid } from "./ids";
import type { FollowUp, FollowUpEvent, ID } from "../types";
import { currentWorkspaceFor, findTask, isRecent, logTask, notifyUsers, nowISO } from "./helpers";
import type { AppActions, AppState, GetState, SetState } from "./types";

const ev = (by: ID, type: FollowUpEvent["type"], detail?: string): FollowUpEvent => ({
  id: uid("fh"),
  at: nowISO(),
  by,
  type,
  detail,
});

export function createFollowUpSlice(
  set: SetState,
  _get: GetState,
): Pick<
  AppActions,
  | "createFollowUp"
  | "updateFollowUp"
  | "completeFollowUp"
  | "snoozeFollowUp"
  | "snoozeFollowUpUntil"
  | "rescheduleFollowUp"
  | "cancelFollowUp"
  | "reopenFollowUp"
  | "addFollowUpUpdate"
  | "deleteFollowUp"
  | "startTimer"
  | "pauseTimer"
  | "stopTimer"
  | "addManualTime"
> {
  const mutate = (id: ID, fn: (f: FollowUp, s: AppState) => void) =>
    set((s) => {
      const f = s.followUps.find((x) => x.id === id);
      if (f) {
        fn(f, s);
        f.updatedAt = nowISO();
      }
    });

  const notifyChange = (s: AppState, f: FollowUp, title: string) => {
    if (f.queryId) return;
    const audience = [f.createdBy, f.ownerId, ...f.recipientIds];
    if (f.visibility === "shared" && f.relatedUserId) audience.push(f.relatedUserId);
    notifyUsers(s, audience, {
      type: "reminder",
      category: "followups",
      title,
      body: f.title,
      link: { kind: "followup", id: f.id },
      workspaceId: f.workspaceId,
    });
  };

  const stopRunning = (s: AppState, userId: ID, reason: "pause" | "stop", taskId?: ID) => {
    let stopped: ID | undefined;
    for (const e of s.timeEntries) {
      if (e.userId === userId && !e.endedAt && (!taskId || e.taskId === taskId)) {
        e.endedAt = nowISO();
        e.endReason = reason;
        stopped = e.taskId;
      }
    }
    return stopped;
  };

  return {
    createFollowUp: (input) => {
      const id = uid("fu");
      set((s) => {
        const actor = s.currentUserId;
        const task = input.taskId ? findTask(s, input.taskId) : undefined;
        const q = input.queryId ? s.queries.find((x) => x.id === input.queryId) : undefined;
        const ts = nowISO();
        const f: FollowUp = {
          id,
          workspaceId: input.workspaceId ?? task?.workspaceId ?? q?.workspaceId ?? currentWorkspaceFor(s),
          createdBy: actor,
          createdAt: ts,
          updatedAt: ts,
          title: input.title.trim(),
          description: input.description,
          scheduledAt: input.scheduledAt,
          status: "pending",
          priority: input.priority,
          ownerId: input.ownerId ?? actor,
          relatedUserId: input.relatedUserId,
          relatedPersonName: input.relatedPersonName,
          taskId: input.taskId,
          queryId: input.queryId,
          projectId: input.projectId,
          clientName: input.clientName,
          recipientIds: input.recipientIds ?? [],
          reminders: input.reminders ?? { offsets: [5], customAt: [] },
          recurrence: input.recurrence,
          // Query follow-ups are always private to the Super Admin.
          visibility: input.queryId ? "private" : (input.visibility ?? "private"),
          history: [ev(actor, "created", fmtRelativeDateTime(input.scheduledAt))],
        };
        s.followUps.unshift(f);
        if (task && !q && f.visibility === "shared")
          logTask(task, actor, "scheduled a follow-up", `${f.title} · ${fmtRelativeDateTime(f.scheduledAt)}`);
        if (q) {
          q.history.unshift({
            id: uid("qh"),
            at: ts,
            by: actor,
            action: `Scheduled follow-up for ${fmtRelativeDateTime(f.scheduledAt)}`,
          });
        }
        const audience = [...f.recipientIds, f.ownerId !== actor ? f.ownerId : undefined];
        if (f.visibility === "shared" && f.relatedUserId) audience.push(f.relatedUserId);
        notifyUsers(s, audience, {
          type: "reminder",
          category: "followups",
          title: "Follow-up scheduled",
          body: `${f.title} · ${fmtRelativeDateTime(f.scheduledAt)}`,
          link: { kind: "followup", id: f.id },
          workspaceId: f.workspaceId,
        });
      });
      return id;
    },

    updateFollowUp: (id, patch) =>
      mutate(id, (f, s) => {
        const prevAt = f.scheduledAt;
        const audienceChanged =
          (patch.ownerId !== undefined && patch.ownerId !== f.ownerId) ||
          patch.recipientIds?.some((u) => !f.recipientIds.includes(u)) ||
          (patch.visibility === "shared" && (f.visibility !== "shared" || patch.relatedUserId !== f.relatedUserId));
        Object.assign(f, patch);
        if (patch.scheduledAt && patch.scheduledAt !== prevAt) {
          f.snoozedUntil = undefined;
          f.history.unshift(ev(s.currentUserId, "rescheduled", fmtRelativeDateTime(patch.scheduledAt)));
          notifyChange(s, f, "Follow-up rescheduled");
        } else if (audienceChanged) notifyChange(s, f, "Follow-up updated");
      }),

    completeFollowUp: (id, note) =>
      mutate(id, (f, s) => {
        f.status = "done";
        f.completedAt = nowISO();
        f.history.unshift(ev(s.currentUserId, "completed", note));
        notifyChange(s, f, "Follow-up completed");
        if (f.recurrence) {
          const next = nextOccurrence(f.recurrence, f.scheduledAt);
          if (next) {
            const copy: FollowUp = {
              ...JSON.parse(JSON.stringify(f)),
              id: uid("fu"),
              status: "pending",
              scheduledAt: next,
              snoozedUntil: undefined,
              completedAt: undefined,
              createdAt: nowISO(),
              updatedAt: nowISO(),
              history: [ev(s.currentUserId, "created", "Next recurring occurrence")],
            };
            s.followUps.unshift(copy);
          }
        }
      }),

    snoozeFollowUp: (id, minutes) =>
      mutate(id, (f, s) => {
        // Push a follow-up that is not due yet back from its own time, never earlier than it was.
        const from = Math.max(Date.now(), Date.parse(followUpDueAt(f)));
        f.snoozedUntil = new Date(from + minutes * 60_000).toISOString();
        f.history.unshift(
          ev(s.currentUserId, "snoozed", `${minutes} min — until ${fmtRelativeDateTime(f.snoozedUntil)}`),
        );
      }),

    snoozeFollowUpUntil: (id, until) =>
      mutate(id, (f, s) => {
        f.snoozedUntil = until;
        f.history.unshift(ev(s.currentUserId, "snoozed", `until ${fmtRelativeDateTime(until)}`));
      }),

    rescheduleFollowUp: (id, at, reason) =>
      mutate(id, (f, s) => {
        if (f.scheduledAt === at && !f.snoozedUntil && f.status === "pending") return;
        f.scheduledAt = at;
        f.snoozedUntil = undefined;
        if (f.status !== "pending") f.status = "pending";
        notifyChange(s, f, "Follow-up rescheduled");
        f.history.unshift(
          ev(s.currentUserId, "rescheduled", `${fmtRelativeDateTime(at)}${reason ? ` — ${reason}` : ""}`),
        );
      }),

    cancelFollowUp: (id, reason) =>
      mutate(id, (f, s) => {
        if (f.status === "cancelled") return;
        f.status = "cancelled";
        notifyChange(s, f, "Follow-up cancelled");
        f.history.unshift(ev(s.currentUserId, "cancelled", reason));
      }),

    reopenFollowUp: (id) =>
      mutate(id, (f, s) => {
        f.status = "pending";
        f.completedAt = undefined;
        f.history.unshift(ev(s.currentUserId, "reopened"));
      }),

    addFollowUpUpdate: (id, text) =>
      mutate(id, (f, s) => {
        f.history.unshift(ev(s.currentUserId, "update", text.trim()));
        notifyChange(s, f, "New follow-up message");
      }),

    deleteFollowUp: (id) =>
      set((s) => {
        s.followUps = s.followUps.filter((f) => f.id !== id);
      }),

    /* ---------------------------- time tracking ---------------------------- */

    startTimer: (taskId) => {
      let stoppedTaskId: ID | undefined;
      set((s) => {
        const userId = s.currentUserId;
        const t = findTask(s, taskId);
        if (!t) return;
        // Prevent overlapping timers: stop any other running timer first.
        const stopped = stopRunning(s, userId, "stop");
        if (stopped && stopped !== taskId) stoppedTaskId = stopped;
        s.timeEntries.push({ id: uid("te"), taskId, userId, workspaceId: t.workspaceId, startedAt: nowISO() });
        if (t.status === "todo") {
          t.status = "in_progress";
          logTask(t, userId, "started working", "moved to In Progress");
        } else {
          logTask(t, userId, "started the timer");
        }
      });
      return { stoppedTaskId };
    },

    pauseTimer: (taskId) =>
      set((s) => {
        stopRunning(s, s.currentUserId, "pause", taskId);
      }),

    stopTimer: (taskId) =>
      set((s) => {
        const stopped = stopRunning(s, s.currentUserId, "stop", taskId);
        const t = findTask(s, taskId);
        if (stopped && t) logTask(t, s.currentUserId, "stopped the timer");
      }),

    addManualTime: (taskId, minutes, note, at) =>
      set((s) => {
        const t = findTask(s, taskId);
        if (!t) return;
        // A repeated click or resend must not log the same time twice.
        const repeat =
          !at &&
          s.timeEntries.some(
            (e) =>
              e.taskId === taskId &&
              e.userId === s.currentUserId &&
              e.manualMinutes === minutes &&
              e.note === note &&
              isRecent(e.endedAt, 10_000),
          );
        if (repeat) return;
        const end = at ? new Date(at) : new Date();
        const start = new Date(end.getTime() - minutes * 60_000);
        s.timeEntries.push({
          id: uid("te"),
          taskId,
          userId: s.currentUserId,
          workspaceId: t.workspaceId,
          startedAt: start.toISOString(),
          endedAt: end.toISOString(),
          manualMinutes: minutes,
          note,
          endReason: "stop",
        });
        logTask(t, s.currentUserId, "added manual time", `${minutes} min${note ? ` — ${note}` : ""}`);
      }),
  };
}
