import type { AppData, FollowUpInput, TaskInput } from "@shared/actions/types";
import { WORKSPACE_IDS } from "@shared/config/organization";
import { canStartTimer, checkTransition, isTerminal } from "@shared/domain";
import {
  activeGrantFor,
  assignableUsers,
  canDeleteTask,
  canEditProject,
  canEditTask,
  canManageFollowUp,
  canReviewTask,
  canUpdateTaskProgress,
  canViewFollowUp,
  canViewProject,
  canViewTask,
  hasPermission,
  isSuperAdmin,
} from "@shared/permissions";
import type { Project, Task, TaskStatus, User, WorkspaceId } from "@shared/types";
import { allow, ApiError } from "./http";
import { PAST_DUE_GRACE_MS, taskDatesProblem } from "@shared/validation";
import { type Operation } from "./schema";

export function authorize(data: AppData, me: User, op: Operation, args: unknown[]) {
  const admin = isSuperAdmin(me);
  const [key, value] = args;
  const person = (id: unknown) => data.users.find((u) => u.id === id);
  const member = (id: unknown, ws: WorkspaceId) => {
    const u = person(id);
    return u?.status === "active" && u.workspaceIds.includes(ws);
  };
  const task = data.tasks.find((t) => t.id === key);
  const query = data.queries.find((q) => q.id === key && me.workspaceIds.includes(q.workspaceId));
  const ws = op.workspace === "all" ? me.workspaceIds[0] : op.workspace;
  allow(me.workspaceIds.includes(ws));
  const validProject = (id: string, workspace: WorkspaceId) =>
    data.projects.some((p) => p.id === id && p.workspaceId === workspace && canViewProject(me, p, data.tasks));

  function checkTask(input: TaskInput, previous?: Task) {
    const workspace =
      input.workspaceId ?? (op.workspace === "all" ? person(input.assigneeIds?.[0])?.workspaceIds[0] : ws);
    allow(workspace && me.workspaceIds.includes(workspace) && input.title && input.dueAt && input.priority);
    const dates = taskDatesProblem(input.startAt, input.dueAt);
    if (dates) throw new ApiError(400, dates);
    // A new open task needs a future deadline. Existing overdue tasks stay editable.
    const due = new Date(input.dueAt).getTime();
    if (!previous && input.status !== "completed" && due < Date.now() - PAST_DUE_GRACE_MS)
      throw new ApiError(400, "Choose a deadline in the future.");
    const allowed = new Set(assignableUsers(me, data.users, workspace).map((u) => u.id));
    allow(
      input.assigneeIds?.length && input.assigneeIds.every((id) => allowed.has(id)),
      "Choose assignees in your workspace.",
    );
    allow(!input.ownerId || input.assigneeIds.includes(input.ownerId));
    allow(!input.projectId || validProject(input.projectId, workspace));
    allow(
      !input.reviewerId ||
        (member(input.reviewerId, workspace) && hasPermission(person(input.reviewerId), "task.review")),
    );
    if (previous) {
      allow(input.departmentId && input.ownerId && input.reminders && typeof input.approvalRequired === "boolean");
      allow(!previous.approvalRequired || input.approvalRequired || admin);
      allow(previous.workspaceId === input.workspaceId || admin);
    } else allow(input.status !== "completed" || !input.approvalRequired);
  }

  switch (op.name) {
    case "dismissRegistration":
      allow(admin && data.registrationRequests.some((request) => request.id === key));
      return;
    case "addUser":
    case "updateUser": {
      const previous = op.name === "updateUser" ? person(key) : undefined;
      const patch = (previous ? value : key) as User;
      if (op.name === "addUser" && value !== undefined) {
        allow(
          admin && data.registrationRequests.some((r) => r.id === value && r.email === patch.email),
          "Registration has changed. Refresh Team Members and review it again.",
        );
      }
      if (!admin)
        allow(
          previous?.id === me.id &&
            Object.keys(patch).every((k) => ["name", "title", "phone", "avatarColor"].includes(k)),
        );
      if (op.name === "updateUser") allow(previous);
      const user = { ...previous, ...patch };
      allow(
        user.email &&
          user.name &&
          user.workspaceIds?.length &&
          user.role &&
          user.departmentId &&
          user.avatarColor &&
          user.managedDepartmentIds &&
          typeof user.title === "string",
      );
      if (previous?.role === "super_admin") {
        allow(user.role === previous.role && WORKSPACE_IDS.every((id) => user.workspaceIds.includes(id)));
      } else allow(user.role !== "super_admin", "Only the owner can have full access.");
      if (data.users.some((u) => u.id !== previous?.id && u.email.toLowerCase() === user.email.toLowerCase())) {
        throw new ApiError(409, "This email already has a team account.");
      }
      return;
    }
    case "setUserStatus":
      allow(admin && person(key) && key !== me.id);
      return;
    case "updateOrgSettings":
      allow(admin && Object.values(key as object).every((v) => v !== undefined));
      return;
    case "updateUserSettings":
      allow(Object.values(key as object).every((v) => v !== undefined));
      return;
    case "setReportedActivity":
    case "createNote":
    case "markAllNotificationsRead":
      return;
    case "markNotificationRead":
      allow(data.notifications.some((n) => n.id === key && n.userId === me.id));
      return;
    case "createReminder": {
      const { noteId } = key as { noteId?: string };
      allow(!noteId || data.notes.some((n) => n.id === noteId && n.userId === me.id));
      return;
    }
    case "updateReminder":
    case "toggleReminderDone":
    case "deleteReminder":
      allow(data.reminders.some((r) => r.id === key && r.userId === me.id));
      return;
    case "updateNote":
    case "deleteNote":
      allow(data.notes.some((n) => n.id === key && n.userId === me.id));
      allow(!value || Object.entries(value).every(([k, v]) => k === "reminderAt" || v !== undefined));
      return;
    case "createProject":
    case "updateProject":
    case "deleteProject": {
      const p = data.projects.find((x) => x.id === key);
      if (op.name === "createProject") allow(hasPermission(me, "project.create"));
      else allow(p && me.workspaceIds.includes(p.workspaceId) && canEditProject(me, p));
      if (op.name !== "deleteProject") {
        const input = (value ?? key) as Project;
        allow(
          me.workspaceIds.includes(input.workspaceId) &&
            member(input.managerId, input.workspaceId) &&
            input.memberIds.every((id) => member(id, input.workspaceId)),
        );
        allow(hasPermission(person(input.managerId), "project.create"));
        if (new Date(input.startDate) > new Date(input.deadline))
          throw new ApiError(400, "Project deadline must be after the start date.");
      }
      return;
    }
    case "createTask":
      checkTask(key as TaskInput);
      return;
    case "createResolutionTask":
      allow(admin && query);
      checkTask(value as TaskInput);
      return;
    case "createFollowUp":
    case "updateFollowUp": {
      const f = data.followUps.find((x) => x.id === key);
      if (op.name === "updateFollowUp") allow(f && canViewFollowUp(me, f, data.tasks) && canManageFollowUp(me, f));
      const input = (value ?? key) as FollowUpInput;
      const linked = data.tasks.find((t) => t.id === input.taskId);
      const q = data.queries.find((q) => q.id === input.queryId);
      const target = input.workspaceId ?? f?.workspaceId ?? linked?.workspaceId ?? q?.workspaceId ?? ws;
      allow(me.workspaceIds.includes(target));
      if (f) input.workspaceId = target;
      if (input.queryId) {
        allow(admin && q?.workspaceId === target && (!input.ownerId || input.ownerId === me.id));
        input.visibility = "private";
        input.recipientIds = [];
      }
      allow(!input.taskId || (linked && linked.workspaceId === target && canViewTask(me, linked)));
      allow(!input.projectId || validProject(input.projectId, target));
      for (const id of [input.relatedUserId, input.ownerId, ...(input.recipientIds ?? [])]) {
        if (id && id !== me.id) allow(hasPermission(me, "followup.forOthers") && member(id, target));
      }
      return;
    }
    case "completeFollowUp":
    case "snoozeFollowUp":
    case "snoozeFollowUpUntil":
    case "rescheduleFollowUp":
    case "cancelFollowUp":
    case "reopenFollowUp":
    case "addFollowUpUpdate":
    case "deleteFollowUp": {
      const f = data.followUps.find((x) => x.id === key);
      allow(f && canViewFollowUp(me, f, data.tasks));
      allow(op.name === "addFollowUpUpdate" || canManageFollowUp(me, f));
      if (op.name === "completeFollowUp") allow(f.status === "pending");
      return;
    }
    case "submitQuery": {
      const { relatedTaskId, category } = key as { relatedTaskId?: string; category: string };
      allow(data.orgSettings.helpDeskCategories.includes(category), "Choose a current help desk category.");
      allow(
        hasPermission(me, "query.submit") &&
          (!relatedTaskId || data.tasks.some((t) => t.id === relatedTaskId && canViewTask(me, t))),
      );
      return;
    }
    case "addAdminNote":
    case "deleteAdminNote":
      allow(admin);
      return;
    case "shareQuery":
      allow(admin && query && member((value as { assigneeId: string }).assigneeId, query.workspaceId));
      return;
    case "delegateReply":
      allow(query && activeGrantFor(me, query)?.id === value);
      return;
    case "replyToQuery":
      allow(
        query && query.status !== "archived" && (admin || (query.employeeId === me.id && args[3] !== "info_request")),
      );
      return;
    case "markQueryRead":
      allow(query && (admin || query.employeeId === me.id));
      return;
    case "confirmQueryResolution":
      allow(query?.employeeId === me.id);
      return;
    case "reopenQuery":
      // The admin inbox offers Reopen on resolved and archived queries too.
      allow(query && (admin || query.employeeId === me.id));
      return;
    case "setQueryPriority":
    case "setQueryStatus":
    case "setResolutionDeadline":
    case "revokeGrant":
    case "resolveQuery":
    case "archiveQuery":
      allow(admin && query);
      return;
  }

  allow(task && canViewTask(me, task));
  switch (op.name) {
    case "approveTask":
    case "requestRevision":
      allow(canReviewTask(me, task) && task.status === "submitted" && task.submissions.length);
      return;
    case "deleteTask":
      allow(canDeleteTask(me, task));
      return;
    case "updateTask":
      allow(canEditTask(me, task));
      checkTask({ ...task, ...(value as Partial<Task>) }, task);
      return;
    case "duplicateTask":
      allow(canEditTask(me, task) && !task.resolutionForQueryId);
      checkTask(task, task);
      return;
    case "toggleArchiveTask":
    case "removeChecklistItem":
    case "removeTaskAttachment":
      allow(canEditTask(me, task));
      return;
    case "submitTask":
      allow(task.assigneeIds.includes(me.id) && !isTerminal(task.status) && task.status !== "submitted");
      return;
    case "setTaskStatus": {
      allow(canUpdateTaskProgress(me, task));
      const check = checkTransition(task, value as TaskStatus, {
        canReview: canReviewTask(me, task),
        isAssignee: task.assigneeIds.includes(me.id),
      });
      if (!check.ok) throw new ApiError(409, check.reason);
      return;
    }
    case "addComment":
    case "cancelFollowUpsForTask":
      return;
    case "startTimer":
      allow(canUpdateTaskProgress(me, task) && canStartTimer(task));
      return;
    case "stopTimer":
    case "pauseTimer":
    case "addManualTime":
    case "addChecklistItem":
    case "toggleChecklistItem":
    case "setManualProgress":
    case "addTaskAttachment":
      allow(canUpdateTaskProgress(me, task));
      return;
    default:
      throw new ApiError(403, "Unknown action.");
  }
}
