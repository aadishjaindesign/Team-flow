import { ROLES } from "./constants";
import type {
  Access,
  FollowUp,
  Note,
  Permission,
  PrivateAdminNote,
  Project,
  Query,
  QueryAccessGrant,
  Reminder,
  Task,
  User,
  WorkspaceId,
  WorkspaceScope,
} from "./types";

const grants: Partial<Record<Permission, Access>> = {
  "task.assign": "tasks",
  "task.assignAny": "tasks",
  "task.review": "approvals",
  "approvals.view": "approvals",
  "team.view": "directory",
  "reports.view": "reports",
  "project.create": "projects",
  "followup.forOthers": "followups",
};
export function delegated(user: User, key: Access) {
  return user.status === "active" && user.role === "employee" && !!user.access?.includes(key);
}

export function hasPermission(user: User | undefined, perm: Permission): boolean {
  if (!user || user.status !== "active") return false;
  const key = grants[perm];
  if (key && delegated(user, key)) return true;
  return ROLES.find((r) => r.key === user.role)?.permissions.includes(perm) ?? false;
}

export const isSuperAdmin = (u?: User) => u?.role === "super_admin";
export const isManager = (u?: User) => u?.role === "manager";

/** Workspaces the user may see in the current scope. */
export function scopeWorkspaces(user: User, scope: WorkspaceScope): WorkspaceId[] {
  if (scope === "all") return user.workspaceIds;
  return user.workspaceIds.includes(scope) ? [scope] : [];
}

export function inScope(record: { workspaceId: WorkspaceId }, user: User, scope: WorkspaceScope) {
  return scopeWorkspaces(user, scope).includes(record.workspaceId);
}

/* --------------------------------- Tasks --------------------------------- */

export function managesDepartment(user: User, departmentId: string) {
  return isManager(user) && user.managedDepartmentIds.includes(departmentId);
}

export function canViewTask(user: User, task: Task): boolean {
  if (user.status !== "active" || !user.workspaceIds.includes(task.workspaceId)) return false;
  if (isSuperAdmin(user)) return true;
  if (task.resolutionForQueryId) return task.assigneeIds.includes(user.id);
  if (task.assigneeIds.includes(user.id) || task.createdBy === user.id || task.ownerId === user.id) return true;
  if (delegated(user, "tasks")) return true;
  if (task.reviewerId === user.id && hasPermission(user, "task.review")) return true;
  if (delegated(user, "approvals") && task.submissions.length && canReviewTask(user, task)) return true;
  return managesDepartment(user, task.departmentId);
}

export function canEditTask(user: User, task: Task): boolean {
  if (isSuperAdmin(user)) return true;
  if (task.resolutionForQueryId) return false;
  if (delegated(user, "tasks") || managesDepartment(user, task.departmentId)) return true;
  return task.createdBy === user.id && (user.role !== "employee" || task.assigneeIds.every((id) => id === user.id));
}

export function canUpdateTaskProgress(user: User, task: Task): boolean {
  return canEditTask(user, task) || task.assigneeIds.includes(user.id);
}

/** Work under review, or approved work, can only be moved on by a reviewer. */
export function isStatusLockedForReview(user: User, task: Task): boolean {
  return (
    !canReviewTask(user, task) && (task.status === "submitted" || (task.status === "completed" && task.approvalRequired))
  );
}

export function canReviewTask(user: User, task: Task): boolean {
  if (!hasPermission(user, "task.review")) return false;
  if (isSuperAdmin(user)) return true;
  if (task.resolutionForQueryId || task.assigneeIds.includes(user.id)) return false;
  if (task.reviewerId) return task.reviewerId === user.id;
  if (delegated(user, "approvals")) return true;
  return managesDepartment(user, task.departmentId) && !task.assigneeIds.includes(user.id);
}

export function canDeleteTask(user: User, task: Task): boolean {
  return hasPermission(user, "task.delete") && canEditTask(user, task);
}

/** People this user may assign work to. */
export function assignableUsers(user: User, users: User[], workspaceId: WorkspaceId): User[] {
  const active = users.filter((u) => u.status === "active" && u.workspaceIds.includes(workspaceId));
  if (hasPermission(user, "task.assignAny")) return active;
  if (isManager(user)) {
    return active.filter((u) => u.id === user.id || user.managedDepartmentIds.includes(u.departmentId));
  }
  return active.filter((u) => u.id === user.id);
}

/* ------------------------------- Follow-ups ------------------------------ */

export function canViewFollowUp(user: User, f: FollowUp, tasks?: Task[]): boolean {
  if (user.status !== "active" || !user.workspaceIds.includes(f.workspaceId)) return false;
  // Follow-ups linked to a private query are confidential to their owner.
  if (f.queryId) return f.ownerId === user.id && isSuperAdmin(user);
  if (isSuperAdmin(user)) return true;
  if (f.ownerId === user.id || f.createdBy === user.id) return true;
  if (f.visibility === "shared" && (f.relatedUserId === user.id || f.recipientIds.includes(user.id))) return true;
  if (isManager(user) && f.taskId && tasks) {
    const t = tasks.find((x) => x.id === f.taskId);
    if (t && managesDepartment(user, t.departmentId) && f.visibility === "shared") return true;
  }
  return false;
}

export function canManageFollowUp(user: User, f: FollowUp) {
  return isSuperAdmin(user) || f.ownerId === user.id || f.createdBy === user.id;
}

/* ------------------------------- Help desk ------------------------------- */

/** Full query access: only the submitting employee and the Super Admin. */
export function canViewQuery(user: User, q: Query): boolean {
  if (isSuperAdmin(user)) return true;
  return q.employeeId === user.id;
}

export function activeGrantFor(user: User, q: Query): QueryAccessGrant | undefined {
  return q.accessGrants.find((g) => g.grantedTo === user.id && !g.revokedAt);
}

export function canViewAdminNote(user: User, _note: PrivateAdminNote): boolean {
  return hasPermission(user, "adminNotes.view");
}

/**
 * A redacted projection of a query for a delegate who received an explicit
 * access grant (Option A). Only fields the Super Admin selected are included.
 */
export interface SharedQueryView {
  queryId: string;
  code: string;
  grantId: string;
  title?: string;
  description?: string;
  category?: string;
  employeeId?: string;
  attachments: Query["attachments"];
  messages: Query["messages"];
  instructions: string;
  priority: Query["priority"];
  resolutionDeadline?: string;
  status: Query["status"];
  grantedAt: string;
  delegateReplies: QueryAccessGrant["delegateReplies"];
}

export function sharedQueryView(q: Query, grant: QueryAccessGrant): SharedQueryView {
  return {
    queryId: q.id,
    code: q.code,
    grantId: grant.id,
    title: grant.share.title ? q.title : undefined,
    description: grant.share.description ? q.description : undefined,
    category: grant.share.category ? q.category : undefined,
    employeeId: grant.share.employeeIdentity ? q.employeeId : undefined,
    attachments: q.attachments.filter((a) => grant.share.attachmentIds.includes(a.id)),
    messages: q.messages.filter((m) => grant.share.messageIds.includes(m.id)),
    instructions: grant.instructions,
    priority: q.priority,
    resolutionDeadline: q.resolutionDeadline,
    status: q.status,
    grantedAt: grant.grantedAt,
    delegateReplies: grant.delegateReplies,
  };
}

/* ------------------------------ Other records ---------------------------- */

export function canViewProject(user: User, p: Project, tasks: Task[]): boolean {
  if (user.status !== "active" || !user.workspaceIds.includes(p.workspaceId)) return false;
  if (isSuperAdmin(user)) return true;
  if (p.managerId === user.id || p.memberIds.includes(user.id)) return true;
  return tasks.some((t) => t.projectId === p.id && canViewTask(user, t) && !t.resolutionForQueryId);
}

export function canEditProject(user: User, p: Project) {
  return isSuperAdmin(user) || (p.managerId === user.id && hasPermission(user, "project.create"));
}

/** Notes and personal reminders are always private to their owner. */
export const canViewNote = (user: User, n: Note) => n.userId === user.id;
export const canViewReminder = (user: User, r: Reminder) => r.userId === user.id;

export function canViewUserProfile(viewer: User, target: User): boolean {
  if (viewer.id === target.id) return true;
  if (isSuperAdmin(viewer) || delegated(viewer, "directory")) return true;
  if (isManager(viewer)) return viewer.managedDepartmentIds.includes(target.departmentId);
  return false;
}

/* --------------------------------- Navigation ---------------------------- */

export type NavKey =
  | "dashboard"
  | "my-tasks"
  | "tasks"
  | "follow-ups"
  | "calendar"
  | "projects"
  | "team"
  | "approvals"
  | "help-desk"
  | "notifications"
  | "notes"
  | "reports"
  | "settings";

export function canAccessPage(user: User, key: NavKey): boolean {
  switch (key) {
    case "tasks":
      return hasPermission(user, "task.assign");
    case "team":
      return hasPermission(user, "team.view");
    case "approvals":
      return hasPermission(user, "approvals.view");
    case "reports":
      return hasPermission(user, "reports.view");
    default:
      return true;
  }
}
