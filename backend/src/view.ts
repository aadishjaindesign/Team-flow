import {
  activeGrantFor,
  canViewFollowUp,
  canViewProject,
  canViewQuery,
  canViewTask,
  canViewUserProfile,
  isSuperAdmin,
  sharedQueryView,
} from "@shared/permissions";
import { collections, type Change, type RecordItem, type SyncResponse } from "@shared/protocol";
import type { AppData } from "@shared/actions/types";
import type { Attachment, Query, User } from "@shared/types";
import { ApiError } from "./http";

export function viewer(data: AppData, id: string) {
  const me = data.users.find((u) => u.id === id && u.status === "active");
  if (!me) throw new ApiError(401, "Session ended.");
  return me;
}

function visibleQuery(me: User, q: Query): Query | undefined {
  if (!me.workspaceIds.includes(q.workspaceId)) return;
  if (isSuperAdmin(me)) return q;
  if (canViewQuery(me, q)) {
    return { ...q, history: [], assignments: [], accessGrants: [], resolutionTaskIds: [], unreadForAdmin: false };
  }
  const grant = activeGrantFor(me, q);
  if (!grant) return;
  const view = sharedQueryView(q, grant);
  const redact = (a: Attachment) => (grant.share.employeeIdentity ? a : { ...a, uploadedBy: "" });
  return {
    id: q.id,
    code: q.code,
    createdBy: "",
    workspaceId: q.workspaceId,
    createdAt: grant.grantedAt,
    updatedAt: grant.grantedAt,
    title: view.title ?? "",
    description: view.description ?? "",
    status: view.status,
    category: (view.category as Query["category"]) ?? "Other",
    priority: view.priority,
    employeeId: view.employeeId ?? "",
    resolutionDeadline: view.resolutionDeadline,
    attachments: view.attachments.map(redact),
    history: [],
    assignments: [],
    resolutionTaskIds: [],
    messages: view.messages.map((m) => ({
      ...m,
      authorId: grant.share.employeeIdentity ? m.authorId : "",
      attachments: [],
    })),
    accessGrants: [grant],
    unreadForAdmin: false,
    unreadForEmployee: false,
  };
}

export function project(data: AppData, id: string): AppData {
  const me = viewer(data, id);
  const admin = isSuperAdmin(me);
  const users = data.users
    .filter((u) => u.workspaceIds.some((w) => me.workspaceIds.includes(w)))
    .map((u) => {
      if (admin) return u;
      const { pendingActivation: _pending, ...profile } = u;
      return canViewUserProfile(me, u)
        ? profile
        : {
            ...profile,
            email: "",
            phone: undefined,
            reportedActivity: undefined,
            reportedActivityAt: undefined,
            joinedAt: "",
            managedDepartmentIds: [],
            workspaceIds: u.workspaceIds.filter((w) => me.workspaceIds.includes(w)),
          };
    });
  const tasks = data.tasks
    .filter((t) => canViewTask(me, t))
    .map((t) => (admin || !t.resolutionForQueryId ? t : { ...t, resolutionForQueryId: undefined }));
  const followUps = data.followUps.filter((f) => canViewFollowUp(me, f, data.tasks));
  const queries = data.queries.map((q) => visibleQuery(me, q)).filter((q): q is Query => !!q);
  const reminders = data.reminders.filter((r) => r.userId === id);
  const notes = data.notes.filter((n) => n.userId === id);
  const linkedProjects = new Set(
    data.tasks.filter((t) => t.projectId && !t.resolutionForQueryId && canViewTask(me, t)).map((t) => t.projectId),
  );
  const projects = data.projects.filter(
    (p) => canViewProject(me, p, []) || (me.workspaceIds.includes(p.workspaceId) && linkedProjects.has(p.id)),
  );
  const ids = (items: { id: string }[]) => new Set(items.map((x) => x.id));
  const visible = {
    task: ids(tasks),
    query: ids(queries),
    followup: ids(followUps),
    project: ids(projects),
    note: ids(notes),
    reminder: ids(reminders),
  };
  const notifications = data.notifications.filter(
    (n) => n.userId === id && (!n.link || n.link.kind === "page" || visible[n.link.kind].has(n.link.id)),
  );
  return {
    ...data,
    currentUserId: id,
    workspace: me.workspaceIds.length === 1 ? me.workspaceIds[0] : "all",
    sidebarCollapsed: false,
    users,
    tasks,
    followUps,
    queries,
    reminders,
    projects,
    notifications,
    notes,
    timeEntries: data.timeEntries.filter((e) => visible.task.has(e.taskId)),
    adminNotes: admin ? data.adminNotes : [],
    registrationRequests: admin ? data.registrationRequests : [],
    userSettings: data.userSettings[id] ? { [id]: data.userSettings[id] } : {},
    firedReminderKeys: {},
    lastEngineRunAt: undefined,
  };
}

// Project both revisions independently so permission changes also send removals.
// Only IDs and records already visible to this account can appear in a delta.
export function syncView(state: AppData, revision: number, actor: string, prior?: AppData): SyncResponse {
  // Heartbeats and focus checks usually reference the current immutable snapshot.
  if (state === prior) {
    viewer(state, actor);
    return { revision, changes: [], data: {} };
  }
  const next = project(state, actor);
  if (!prior || !prior.users.some((u) => u.id === actor && u.status === "active")) return { revision, data: next };
  const prev = project(prior, actor);
  const changes: Change[] = [];
  const data: Partial<AppData> = {};
  for (const key of collections) {
    const old = new Map<string, RecordItem>(prev[key].map((item) => [item.id, item]));
    const changed = next[key].filter((item) => {
      const before = old.get(item.id);
      old.delete(item.id);
      return before !== item && JSON.stringify(before) !== JSON.stringify(item);
    });
    const reordered = next[key].length !== prev[key].length || next[key].some((v, i) => prev[key][i]?.id !== v.id);
    if (changed.length || reordered)
      changes.push({
        key,
        changed,
        removed: [...old.keys()],
        order: reordered ? next[key].map((x) => x.id) : undefined,
      });
  }
  if (prev.userSettings[actor] !== next.userSettings[actor]) data.userSettings = next.userSettings;
  if (prev.orgSettings !== next.orgSettings) data.orgSettings = next.orgSettings;
  if (prev.queryCounter !== next.queryCounter) data.queryCounter = next.queryCounter;
  return { revision, changes, data };
}

export function attached(view: AppData, fileId: string) {
  const contains = (a: Attachment[]) => a.some((x) => x.id === fileId);
  return (
    view.tasks.some((t) => contains(t.attachments) || t.submissions.some((s) => contains(s.attachments))) ||
    view.queries.some((q) => contains(q.attachments) || q.messages.some((m) => contains(m.attachments)))
  );
}
