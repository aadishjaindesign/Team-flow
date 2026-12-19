import { OWNER_DEPARTMENT } from "../config/organization";
import { canManageFollowUp, delegated } from "../permissions";
import { TASK_STATUS } from "../constants";
import { fmtRelativeDateTime } from "../dates";
import { managersFor, nextOccurrence, parseMentions } from "../domain";
import { uid } from "./ids";
import type { ID, Task } from "../types";
import {
  currentWorkspaceFor,
  findTask,
  firstName,
  getUser,
  isRecent,
  logTask,
  notifyUsers,
  nowISO,
  superAdminIds,
} from "./helpers";
import type { AppActions, AppState, GetState, SetState, TaskInput } from "./types";

/** Build a task record from input (shared by createTask and resolution tasks). */
export function buildTask(s: AppState, input: TaskInput): Task {
  const actorId = s.currentUserId;
  const primary = getUser(s, input.assigneeIds[0]);
  const workspaceId =
    input.workspaceId ?? (s.workspace !== "all" ? s.workspace : (primary?.workspaceIds[0] ?? currentWorkspaceFor(s)));
  const ts = nowISO();
  return {
    id: uid("task"),
    workspaceId,
    createdBy: actorId,
    createdAt: ts,
    updatedAt: ts,
    title: input.title.trim(),
    description: input.description,
    status: input.status ?? "todo",
    priority: input.priority,
    departmentId: input.departmentId ?? primary?.departmentId ?? OWNER_DEPARTMENT,
    projectId: input.projectId,
    assigneeIds: input.assigneeIds,
    ownerId: input.ownerId ?? input.assigneeIds[0] ?? actorId,
    startAt: input.startAt,
    dueAt: input.dueAt,
    estimateMinutes: input.estimateMinutes,
    checklist: input.checklist ?? [],
    manualProgress: input.manualProgress,
    color: input.color,
    approvalRequired: input.approvalRequired ?? false,
    reviewerId: input.reviewerId,
    reminders: input.reminders ?? { offsets: [15], customAt: [] },
    recurrence: input.recurrence,
    seriesId: input.seriesId,
    archived: false,
    attachments: input.attachments ?? [],
    comments: [],
    activity: [{ id: uid("act"), actorId, action: "created the task", at: ts }],
    submissions: [],
    approvals: [],
    resolutionForQueryId: input.resolutionForQueryId,
  };
}

export function insertTask(s: AppState, task: Task) {
  s.tasks.unshift(task);
  notifyUsers(s, task.assigneeIds, {
    type: "task_assigned",
    category: "tasks",
    title: "New task assigned",
    body: `${task.title} · due ${fmtRelativeDateTime(task.dueAt)}`,
    link: { kind: "task", id: task.id },
    workspaceId: task.workspaceId,
  });
}

/** Side effects whenever a task becomes completed. */
function onCompleted(s: AppState, task: Task) {
  task.completedAt = nowISO();

  // Confidential resolution task: tell the Super Admin, never the original employee.
  if (task.resolutionForQueryId) {
    const q = s.queries.find((x) => x.id === task.resolutionForQueryId);
    if (q) {
      q.history.unshift({
        id: uid("qh"),
        at: nowISO(),
        by: s.currentUserId,
        action: `Resolution task completed by ${firstName(s, s.currentUserId)} — awaiting admin review`,
      });
      q.unreadForAdmin = true;
      q.updatedAt = nowISO();
      notifyUsers(
        s,
        superAdminIds(s),
        {
          type: "query_assigned",
          category: "helpdesk",
          title: `Resolution task completed for ${q.code}`,
          body: "Review the work and reply to the employee.",
          link: { kind: "query", id: q.id },
          workspaceId: q.workspaceId,
        },
        { includeActor: true },
      );
    }
  }

  // Recurring: create the next independent occurrence (never completes future ones).
  if (task.recurrence) {
    const seriesId = task.seriesId ?? task.id;
    const hasOpenLater = s.tasks.some(
      (t) =>
        t.id !== task.id &&
        (t.seriesId ?? t.id) === seriesId &&
        t.status !== "completed" &&
        t.status !== "cancelled" &&
        t.dueAt > task.dueAt,
    );
    const next = nextOccurrence(task.recurrence, task.dueAt);
    if (!hasOpenLater && next) {
      const shift = new Date(next).getTime() - new Date(task.dueAt).getTime();
      const occ: Task = {
        ...JSON.parse(JSON.stringify(task)),
        id: uid("task"),
        seriesId,
        status: "todo",
        dueAt: next,
        startAt: task.startAt ? new Date(new Date(task.startAt).getTime() + shift).toISOString() : undefined,
        checklist: task.checklist.map((c) => ({ id: uid("chk"), text: c.text, done: false })),
        manualProgress: task.checklist.length ? undefined : 0,
        submissions: [],
        approvals: [],
        comments: [],
        attachments: [],
        completedAt: undefined,
        createdAt: nowISO(),
        updatedAt: nowISO(),
        activity: [{ id: uid("act"), actorId: s.currentUserId, action: "created recurring occurrence", at: nowISO() }],
      };
      insertTask(s, occ);
    }
  }
}

export function createTaskSlice(
  set: SetState,
  get: GetState,
): Pick<
  AppActions,
  | "createTask"
  | "updateTask"
  | "setTaskStatus"
  | "duplicateTask"
  | "deleteTask"
  | "toggleArchiveTask"
  | "addChecklistItem"
  | "toggleChecklistItem"
  | "removeChecklistItem"
  | "setManualProgress"
  | "addComment"
  | "addTaskAttachment"
  | "removeTaskAttachment"
  | "submitTask"
  | "approveTask"
  | "requestRevision"
  | "cancelFollowUpsForTask"
> {
  const mutateTask = (id: ID, fn: (t: Task, s: AppState) => void) =>
    set((s) => {
      const t = findTask(s, id);
      if (t) fn(t, s);
    });

  return {
    createTask: (input) => {
      const s0 = get();
      // The same task resent moments later (slow network, double submit) is not a second task.
      const assignees = [...input.assigneeIds].sort().join();
      const existing = s0.tasks.find(
        (t) =>
          t.createdBy === s0.currentUserId &&
          !t.resolutionForQueryId &&
          t.title === input.title.trim() &&
          t.dueAt === input.dueAt &&
          [...t.assigneeIds].sort().join() === assignees &&
          isRecent(t.createdAt),
      );
      if (existing) return existing.id;
      const task = buildTask(s0, input);
      set((s) => insertTask(s, task));
      return task.id;
    },

    updateTask: (id, patch, action) =>
      mutateTask(id, (t, s) => {
        const actor = s.currentUserId;
        const before = { ...t, assigneeIds: [...t.assigneeIds] };
        Object.assign(t, patch);
        const deadlineChanged = t.dueAt !== before.dueAt;
        if (
          deadlineChanged ||
          t.priority !== before.priority ||
          t.title !== before.title ||
          t.description !== before.description
        ) {
          notifyUsers(
            s,
            t.assigneeIds.filter((u) => before.assigneeIds.includes(u)),
            {
              type: "system",
              category: "tasks",
              title: deadlineChanged ? "Task deadline changed" : "Task updated",
              body: deadlineChanged ? `${t.title} · due ${fmtRelativeDateTime(t.dueAt)}` : t.title,
              link: { kind: "task", id: t.id },
              workspaceId: t.workspaceId,
            },
          );
        }
        if (patch.assigneeIds) {
          const added = patch.assigneeIds.filter((u) => !before.assigneeIds.includes(u));
          if (added.length) {
            logTask(t, actor, "reassigned the task", added.map((u) => firstName(s, u)).join(", "));
            notifyUsers(s, added, {
              type: "task_assigned",
              category: "tasks",
              title: "Task assigned to you",
              body: t.title,
              link: { kind: "task", id: t.id },
              workspaceId: t.workspaceId,
            });
          }
        }
        if (patch.dueAt && patch.dueAt !== before.dueAt) {
          logTask(t, actor, "changed the deadline", fmtRelativeDateTime(patch.dueAt));
        }
        if (patch.priority && patch.priority !== before.priority) {
          logTask(t, actor, "changed priority", patch.priority);
        }
        if (action) logTask(t, actor, action);
        t.updatedAt = nowISO();
      }),

    setTaskStatus: (id, status) =>
      mutateTask(id, (t, s) => {
        const prev = t.status;
        if (prev === status) return;
        t.status = status;
        logTask(t, s.currentUserId, `moved to ${TASK_STATUS[status].label}`, `from ${TASK_STATUS[prev].label}`);
        if (status === "completed") onCompleted(s, t);
        else if (prev === "completed") t.completedAt = undefined;
        if (status === "blocked") {
          const managers = managersFor(t, s.users).map((u) => u.id);
          notifyUsers(s, [...managers, t.createdBy, ...t.assigneeIds], {
            type: "system",
            category: "tasks",
            title: "Task blocked",
            body: `${t.title} — marked blocked by ${firstName(s, s.currentUserId)}`,
            link: { kind: "task", id: t.id },
            workspaceId: t.workspaceId,
          });
        } else if (!(status === "completed" && t.resolutionForQueryId)) {
          notifyUsers(s, [t.createdBy, ...t.assigneeIds], {
            type: "system",
            category: "tasks",
            title: `Task moved to ${TASK_STATUS[status].label}`,
            body: t.title,
            link: { kind: "task", id: t.id },
            workspaceId: t.workspaceId,
          });
        }
      }),

    duplicateTask: (id) => {
      const src = findTask(get(), id);
      if (!src) return undefined;
      const copy = buildTask(get(), {
        ...src,
        title: `${src.title} (copy)`,
        status: "todo",
        checklist: src.checklist.map((c) => ({ id: uid("chk"), text: c.text, done: false })),
        attachments: [],
        resolutionForQueryId: undefined,
        seriesId: undefined,
      });
      set((s) => insertTask(s, copy));
      return copy.id;
    },

    deleteTask: (id) =>
      set((s) => {
        s.tasks = s.tasks.filter((t) => t.id !== id);
        s.followUps.forEach((f) => {
          if (f.taskId === id) f.taskId = undefined;
        });
        s.queries.forEach((q) => {
          q.resolutionTaskIds = q.resolutionTaskIds.filter((x) => x !== id);
        });
        s.timeEntries = s.timeEntries.filter((e) => e.taskId !== id);
      }),

    toggleArchiveTask: (id) =>
      mutateTask(id, (t, s) => {
        t.archived = !t.archived;
        logTask(t, s.currentUserId, t.archived ? "archived the task" : "restored the task");
      }),

    addChecklistItem: (taskId, text) =>
      mutateTask(taskId, (t, s) => {
        t.checklist.push({ id: uid("chk"), text: text.trim(), done: false });
        logTask(t, s.currentUserId, "added checklist item", text.trim());
      }),

    toggleChecklistItem: (taskId, itemId) =>
      mutateTask(taskId, (t, s) => {
        const item = t.checklist.find((c) => c.id === itemId);
        if (!item) return;
        item.done = !item.done;
        item.doneAt = item.done ? nowISO() : undefined;
        item.doneBy = item.done ? s.currentUserId : undefined;
        logTask(t, s.currentUserId, item.done ? "completed checklist item" : "reopened checklist item", item.text);
        if (item.done && t.status === "todo") {
          t.status = "in_progress";
          logTask(t, s.currentUserId, "moved to In Progress", "auto — checklist started");
        }
      }),

    removeChecklistItem: (taskId, itemId) =>
      mutateTask(taskId, (t) => {
        t.checklist = t.checklist.filter((c) => c.id !== itemId);
        t.updatedAt = nowISO();
      }),

    setManualProgress: (taskId, value) =>
      mutateTask(taskId, (t, s) => {
        t.manualProgress = Math.max(0, Math.min(100, Math.round(value)));
        logTask(t, s.currentUserId, "updated progress", `${t.manualProgress}%`);
      }),

    addComment: (taskId, body) =>
      mutateTask(taskId, (t, s) => {
        const last = t.comments.at(-1);
        if (last && last.authorId === s.currentUserId && last.body === body.trim() && isRecent(last.createdAt)) return;
        const mentions = parseMentions(body, s.users);
        t.comments.push({
          id: uid("cmt"),
          authorId: s.currentUserId,
          body: body.trim(),
          mentions,
          createdAt: nowISO(),
        });
        logTask(t, s.currentUserId, "commented");
        notifyUsers(s, mentions, {
          type: "mention",
          category: "tasks",
          title: `${firstName(s, s.currentUserId)} mentioned you`,
          body: `${t.title}: ${body.slice(0, 80)}`,
          link: { kind: "task", id: t.id },
          workspaceId: t.workspaceId,
        });
        const others = [...t.assigneeIds, t.createdBy, t.ownerId].filter((u) => !mentions.includes(u));
        notifyUsers(s, others, {
          type: "comment",
          category: "tasks",
          title: `${firstName(s, s.currentUserId)} commented`,
          body: `${t.title}: ${body.slice(0, 80)}`,
          link: { kind: "task", id: t.id },
          workspaceId: t.workspaceId,
        });
      }),

    addTaskAttachment: (taskId, attachment) =>
      mutateTask(taskId, (t, s) => {
        t.attachments.push(attachment);
        logTask(t, s.currentUserId, "added attachment", attachment.name);
      }),

    removeTaskAttachment: (taskId, attachmentId) =>
      mutateTask(taskId, (t, s) => {
        const a = t.attachments.find((x) => x.id === attachmentId);
        t.attachments = t.attachments.filter((x) => x.id !== attachmentId);
        if (a) logTask(t, s.currentUserId, "removed attachment", a.name);
      }),

    submitTask: (taskId, input) =>
      mutateTask(taskId, (t, s) => {
        const version = t.submissions.length + 1;
        t.submissions.push({
          id: uid("sub"),
          version,
          submittedBy: s.currentUserId,
          submittedAt: nowISO(),
          notes: input.notes,
          links: input.links,
          attachments: input.attachments,
        });
        t.attachments.push(...input.attachments);
        t.status = "submitted";
        logTask(
          t,
          s.currentUserId,
          version > 1 ? "resubmitted for review" : "submitted for review",
          `Version ${version}`,
        );
        const reviewers = t.reviewerId
          ? [t.reviewerId]
          : [
              ...managersFor(t, s.users).map((u) => u.id),
              ...s.users
                .filter(
                  (u) =>
                    delegated(u, "approvals") &&
                    u.workspaceIds.includes(t.workspaceId) &&
                    !t.assigneeIds.includes(u.id),
                )
                .map((u) => u.id),
              ...superAdminIds(s),
            ];
        notifyUsers(s, t.resolutionForQueryId ? superAdminIds(s) : reviewers, {
          type: "task_submitted",
          category: "approvals",
          title: `${firstName(s, s.currentUserId)} submitted work for review`,
          body: `${t.title} · v${version}`,
          link: { kind: "task", id: t.id },
          workspaceId: t.workspaceId,
        });
      }),

    approveTask: (taskId, feedback) =>
      mutateTask(taskId, (t, s) => {
        const sub = t.submissions[t.submissions.length - 1];
        t.approvals.push({
          id: uid("apr"),
          submissionId: sub?.id ?? "none",
          reviewerId: s.currentUserId,
          decision: "approved",
          feedback,
          at: nowISO(),
        });
        t.status = "completed";
        logTask(t, s.currentUserId, "approved the submission", feedback);
        onCompleted(s, t);
        notifyUsers(s, t.assigneeIds, {
          type: "task_approved",
          category: "approvals",
          title: "Your work was approved",
          body: t.title,
          link: { kind: "task", id: t.id },
          workspaceId: t.workspaceId,
        });
      }),

    requestRevision: (taskId, feedback, revisionDueAt) =>
      mutateTask(taskId, (t, s) => {
        const sub = t.submissions[t.submissions.length - 1];
        t.approvals.push({
          id: uid("apr"),
          submissionId: sub?.id ?? "none",
          reviewerId: s.currentUserId,
          decision: "revision",
          feedback,
          revisionDueAt,
          at: nowISO(),
        });
        t.status = "revision";
        if (revisionDueAt) t.dueAt = revisionDueAt;
        logTask(t, s.currentUserId, "requested a revision", feedback);
        notifyUsers(s, t.assigneeIds, {
          type: "revision_requested",
          category: "approvals",
          title: "Revision requested",
          body: `${t.title}: ${feedback.slice(0, 90)}`,
          link: { kind: "task", id: t.id },
          workspaceId: t.workspaceId,
        });
      }),

    cancelFollowUpsForTask: (taskId) =>
      set((s) => {
        for (const f of s.followUps) {
          if (f.taskId === taskId && f.status === "pending" && canManageFollowUp(getUser(s, s.currentUserId)!, f)) {
            f.status = "cancelled";
            f.updatedAt = nowISO();
            f.history.unshift({
              id: uid("fh"),
              at: nowISO(),
              by: s.currentUserId,
              type: "cancelled",
              detail: "Task completed",
            });
          }
        }
      }),
  };
}
