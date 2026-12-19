import { QUERY_STATUS } from "../constants";
import { fmtRelativeDateTime } from "../dates";
import { isQueryOpen, nextQueryCode } from "../domain";
import { uid } from "./ids";
import type { ID, Query } from "../types";
import {
  currentWorkspaceFor,
  firstName,
  getUser,
  isRecent,
  notifyUsers,
  nowISO,
  REPEAT_WINDOW_MS,
  superAdminIds,
} from "./helpers";
import type { AppActions, AppState, GetState, SetState } from "./types";
import { buildTask, insertTask } from "./tasks";

const isAdmin = (s: AppState) => getUser(s, s.currentUserId)?.role === "super_admin";

export function createHelpDeskSlice(
  set: SetState,
  get: GetState,
): Pick<
  AppActions,
  | "submitQuery"
  | "replyToQuery"
  | "setQueryStatus"
  | "setQueryPriority"
  | "setResolutionDeadline"
  | "markQueryRead"
  | "addAdminNote"
  | "deleteAdminNote"
  | "shareQuery"
  | "revokeGrant"
  | "delegateReply"
  | "createResolutionTask"
  | "resolveQuery"
  | "confirmQueryResolution"
  | "reopenQuery"
  | "archiveQuery"
> {
  const mutate = (id: ID, fn: (q: Query, s: AppState) => void) =>
    set((s) => {
      const q = s.queries.find((x) => x.id === id);
      if (q) {
        fn(q, s);
        q.updatedAt = nowISO();
      }
    });
  const history = (q: Query, by: ID, action: string) => q.history.unshift({ id: uid("qh"), at: nowISO(), by, action });

  /** The same person sent the same text to this thread moments ago (double click or resend). */
  const repeatedMessage = (q: Query, authorId: ID, body: string, kind: string) => {
    for (let i = q.messages.length - 1; i >= 0; i--) {
      const m = q.messages[i]!;
      if (m.authorId !== authorId || m.kind === "system") continue;
      return m.kind === kind && m.body === body.trim() && isRecent(m.createdAt);
    }
    return false;
  };

  /** Notifications to the employee never include admin notes or delegate details. */
  const notifyEmployee = (s: AppState, q: Query, title: string, body = q.title) =>
    notifyUsers(s, [q.employeeId], {
      type: "query_reply",
      category: "helpdesk",
      title,
      body,
      link: { kind: "query", id: q.id },
      workspaceId: q.workspaceId,
    });

  const notifyAdmins = (s: AppState, q: Query, title: string, body?: string) =>
    notifyUsers(s, superAdminIds(s), {
      type: "query_reply",
      category: "helpdesk",
      title,
      body: body ?? q.title,
      link: { kind: "query", id: q.id },
      workspaceId: q.workspaceId,
    });

  return {
    submitQuery: (input) => {
      const s0 = get();
      // A query resent within a few minutes is the same query, not a new ticket.
      const existing = s0.queries.find(
        (q) =>
          q.employeeId === s0.currentUserId &&
          q.status !== "archived" &&
          q.title === input.title.trim() &&
          q.description === input.description.trim() &&
          isRecent(q.createdAt, 5 * REPEAT_WINDOW_MS),
      );
      if (existing) return { id: existing.id, code: existing.code };
      const id = uid("q");
      const code = nextQueryCode(s0.queryCounter);
      set((s) => {
        const actor = s.currentUserId;
        const ts = nowISO();
        const q: Query = {
          id,
          code,
          workspaceId: currentWorkspaceFor(s, actor),
          createdBy: actor,
          createdAt: ts,
          updatedAt: ts,
          title: input.title.trim(),
          description: input.description.trim(),
          category: input.category,
          priority: input.priority,
          status: "new",
          employeeId: actor,
          relatedTaskId: input.relatedTaskId,
          attachments: input.attachments,
          messages: [],
          assignments: [],
          accessGrants: [],
          resolutionTaskIds: [],
          history: [{ id: uid("qh"), at: ts, by: actor, action: "Submitted query" }],
          unreadForAdmin: true,
          unreadForEmployee: false,
        };
        s.queries.unshift(q);
        s.queryCounter += 1;
        notifyUsers(s, superAdminIds(s), {
          type: "query_new",
          category: "helpdesk",
          title: `New private query from ${firstName(s, actor)}`,
          body: q.title,
          link: { kind: "query", id: q.id },
          workspaceId: q.workspaceId,
        });
      });
      return { id, code };
    },

    replyToQuery: (queryId, body, attachments = [], kind = "message") =>
      set((s) => {
        const q = s.queries.find((x) => x.id === queryId);
        const actor = s.currentUserId;
        if (!q || repeatedMessage(q, actor, body, kind)) return;
        q.updatedAt = nowISO();
        const preview = `${q.code} · ${body.trim().slice(0, 110)}`;
        q.messages.push({
          id: uid("qm"),
          queryId,
          authorId: actor,
          body: body.trim(),
          kind,
          attachments,
          createdAt: nowISO(),
        });
        if (isAdmin(s)) {
          q.firstResponseAt ??= nowISO();
          q.unreadForEmployee = true;
          q.unreadForAdmin = false;
          if (kind === "info_request") {
            q.status = "waiting_employee";
            history(q, actor, "Requested more information");
            notifyEmployee(s, q, "Admin needs more information", preview);
          } else {
            if (["new", "in_review", "reopened", "waiting_employee"].includes(q.status)) q.status = "in_progress";
            history(q, actor, "Replied to employee");
            notifyEmployee(s, q, "Admin replied to your query", preview);
          }
        } else {
          q.unreadForAdmin = true;
          q.unreadForEmployee = false;
          if (q.status === "waiting_employee") q.status = "in_progress";
          history(q, actor, attachments.length ? "Employee added details and files" : "Employee replied");
          notifyAdmins(s, q, `${firstName(s, actor)} replied to ${q.code}`, preview);
        }
      }),

    setQueryStatus: (queryId, status) =>
      mutate(queryId, (q, s) => {
        if (q.status === status) return;
        q.status = status;
        if (status === "resolved") q.resolvedAt = nowISO();
        q.unreadForEmployee = true;
        notifyEmployee(s, q, `Query status changed to ${QUERY_STATUS[status].label}`);
        history(q, s.currentUserId, `Status changed to ${QUERY_STATUS[status].label}`);
      }),

    setQueryPriority: (queryId, priority) =>
      mutate(queryId, (q, s) => {
        q.priority = priority;
        history(q, s.currentUserId, `Priority changed to ${priority}`);
      }),

    setResolutionDeadline: (queryId, at) =>
      mutate(queryId, (q, s) => {
        q.resolutionDeadline = at;
        history(
          q,
          s.currentUserId,
          at ? `Resolution deadline set for ${fmtRelativeDateTime(at)}` : "Resolution deadline removed",
        );
      }),

    markQueryRead: (queryId) =>
      set((s) => {
        const q = s.queries.find((x) => x.id === queryId);
        if (!q) return;
        if (isAdmin(s)) {
          q.unreadForAdmin = false;
          if (q.status === "new") q.status = "in_review";
        } else if (q.employeeId === s.currentUserId) q.unreadForEmployee = false;
      }),

    addAdminNote: (input) =>
      set((s) => {
        if (!isAdmin(s)) return;
        const body = input.body.trim();
        const repeated = s.adminNotes.some(
          (n) =>
            n.authorId === s.currentUserId &&
            n.queryId === input.queryId &&
            n.subjectUserId === input.subjectUserId &&
            n.body === body &&
            isRecent(n.createdAt),
        );
        if (repeated) return;
        s.adminNotes.unshift({
          id: uid("an"),
          authorId: s.currentUserId,
          createdAt: nowISO(),
          ...input,
          body: input.body.trim(),
        });
        // Deliberately no notification: private notes must never surface elsewhere.
      }),

    deleteAdminNote: (id) =>
      set((s) => {
        if (!isAdmin(s)) return;
        s.adminNotes = s.adminNotes.filter((n) => n.id !== id);
      }),

    shareQuery: (queryId, input) =>
      mutate(queryId, (q, s) => {
        const actor = s.currentUserId;
        const grantId = uid("grant");
        q.accessGrants.push({
          id: grantId,
          queryId,
          grantedTo: input.assigneeId,
          grantedBy: actor,
          grantedAt: nowISO(),
          share: input.share,
          instructions: input.instructions.trim(),
          delegateReplies: [],
        });
        q.assignments.push({
          id: uid("qa"),
          queryId,
          assigneeId: input.assigneeId,
          mode: "shared",
          assignedBy: actor,
          assignedAt: nowISO(),
        });
        q.status = "assigned";
        history(q, actor, `Shared selected details with ${firstName(s, input.assigneeId)}`);
        notifyUsers(s, [input.assigneeId], {
          type: "query_assigned",
          category: "helpdesk",
          title: "A help desk item was shared with you",
          // Only reveal the title if the admin chose to share it.
          body: input.share.title ? q.title : `${q.code} — see the instructions from the Super Admin`,
          link: { kind: "query", id: q.id },
          workspaceId: q.workspaceId,
        });
      }),

    revokeGrant: (queryId, grantId) =>
      mutate(queryId, (q, s) => {
        const g = q.accessGrants.find((x) => x.id === grantId);
        if (!g) return;
        g.revokedAt = nowISO();
        history(q, s.currentUserId, `Revoked shared access for ${firstName(s, g.grantedTo)}`);
      }),

    delegateReply: (queryId, grantId, body) =>
      mutate(queryId, (q, s) => {
        const g = q.accessGrants.find((x) => x.id === grantId && !x.revokedAt && x.grantedTo === s.currentUserId);
        if (!g) return;
        const last = g.delegateReplies.at(-1);
        if (last && last.authorId === s.currentUserId && last.body === body.trim() && isRecent(last.at)) return;
        g.delegateReplies.push({ id: uid("dr"), authorId: s.currentUserId, body: body.trim(), at: nowISO() });
        q.unreadForAdmin = true;
        history(q, s.currentUserId, `${firstName(s, s.currentUserId)} posted an update for the admin`);
        notifyAdmins(s, q, `${firstName(s, s.currentUserId)} updated shared item ${q.code}`, body.slice(0, 90));
      }),

    createResolutionTask: (queryId, input) => {
      const task = buildTask(get(), { ...input, resolutionForQueryId: queryId });
      set((s) => {
        const q = s.queries.find((x) => x.id === queryId);
        insertTask(s, task); // assignee only sees a normal task notification
        if (!q) return;
        q.resolutionTaskIds.push(task.id);
        q.assignments.push({
          id: uid("qa"),
          queryId,
          assigneeId: task.assigneeIds[0] ?? s.currentUserId,
          mode: "confidential_task",
          assignedBy: s.currentUserId,
          assignedAt: nowISO(),
          taskId: task.id,
        });
        q.status = "assigned";
        q.updatedAt = nowISO();
        history(
          q,
          s.currentUserId,
          `Created confidential resolution task for ${task.assigneeIds.map((u) => firstName(s, u)).join(", ")}`,
        );
      });
      return task.id;
    },

    resolveQuery: (queryId, message) =>
      mutate(queryId, (q, s) => {
        const actor = s.currentUserId;
        // Resolving twice (double click, second tab) must not alert the employee again.
        if (q.status === "resolved" && (!message?.trim() || repeatedMessage(q, actor, message, "message"))) return;
        if (message?.trim()) {
          q.messages.push({
            id: uid("qm"),
            queryId,
            authorId: actor,
            body: message.trim(),
            kind: "message",
            attachments: [],
            createdAt: nowISO(),
          });
          q.firstResponseAt ??= nowISO();
        }
        q.status = "resolved";
        q.resolvedAt = nowISO();
        q.employeeConfirmedAt = undefined;
        q.unreadForEmployee = true;
        history(q, actor, "Marked as resolved");
        notifyEmployee(s, q, "Your query was resolved — please confirm");
      }),

    confirmQueryResolution: (queryId) =>
      mutate(queryId, (q, s) => {
        if (q.employeeId !== s.currentUserId || q.employeeConfirmedAt) return;
        q.employeeConfirmedAt = nowISO();
        q.unreadForEmployee = false;
        history(q, s.currentUserId, "Confirmed resolution");
        notifyAdmins(s, q, `${firstName(s, s.currentUserId)} confirmed ${q.code} is resolved`);
      }),

    reopenQuery: (queryId, reason) =>
      mutate(queryId, (q, s) => {
        const actor = s.currentUserId;
        // Only a resolved or archived query can be reopened; a repeat click is a no-op.
        if (isQueryOpen(q)) return;
        q.status = "reopened";
        q.reopenReason = reason;
        q.resolvedAt = undefined;
        q.employeeConfirmedAt = undefined;
        q.messages.push({
          id: uid("qm"),
          queryId,
          authorId: actor,
          body: `Reopened: ${reason}`,
          kind: "system",
          attachments: [],
          createdAt: nowISO(),
        });
        history(q, actor, `Reopened — ${reason}`);
        if (isAdmin(s)) {
          q.unreadForEmployee = true;
          notifyEmployee(s, q, "Your query was reopened");
        } else {
          q.unreadForAdmin = true;
          notifyAdmins(s, q, `${firstName(s, actor)} reopened ${q.code}`, reason);
        }
      }),

    archiveQuery: (queryId) =>
      mutate(queryId, (q, s) => {
        if (q.status === "archived") return;
        q.status = "archived";
        history(q, s.currentUserId, "Archived");
      }),
  };
}
