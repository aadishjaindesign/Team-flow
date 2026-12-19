import { WORKSPACE_IDS } from "@shared/config/organization";
import { DATE_FORMATS, PRIORITIES, ACCESS } from "@shared/types";
import { z } from "zod";
import { DEPARTMENTS } from "@shared/config/organization";
import { ROLES, REMINDER_OPTIONS, PASTELS, QUERY_STATUS, TASK_STATUS } from "@shared/constants";
import type { AppActions } from "@shared/actions/types";
import {
  MAX_ESTIMATE_MINUTES,
  MAX_JOB_TITLE_LENGTH,
  MAX_PERSON_TEXT_LENGTH,
  nameProblem,
  phoneProblem,
} from "@shared/validation";

const id = z.string().regex(/^[\w-]{1,130}$/);
const ids = z
  .array(id)
  .max(500)
  .refine((items) => new Set(items).size === items.length);
const text = z.string().max(30000);
const title = z.string().trim().min(1).max(500);
const date = z.iso.datetime({ offset: true });
const rule = (check: (value: string) => string | undefined) =>
  z.string().superRefine((value, ctx) => {
    const problem = check(value);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  });
const personName = rule(nameProblem).transform((value) => value.trim().replace(/\s+/g, " "));
const phone = rule(phoneProblem).transform((value) => value.trim());
const personText = z.string().trim().max(MAX_PERSON_TEXT_LENGTH);
const priority = z.enum(PRIORITIES);
const workspaceId = z.enum(WORKSPACE_IDS);
const color = z.enum(PASTELS.map((p) => p.key));
const departmentId = z.enum(DEPARTMENTS.map((d) => d.id));
const offset = z.literal(REMINDER_OPTIONS.map((option) => option.value));
const reminders = z.object({ offsets: z.array(offset), customAt: z.array(date) });
const recurrence = z.object({
  frequency: z.enum(["daily", "weekdays", "weekly", "monthly", "selected_days", "interval"]),
  days: z.array(z.int().min(0).max(6)).optional(),
  intervalDays: z.int().positive().max(3650).optional(),
  endDate: z.union([date, z.iso.date()]).optional(),
});
const attachment = z.strictObject({
  id,
  name: title,
  size: z.int().min(0),
  mime: title,
  uploadedBy: id,
  uploadedAt: date,
  downloadUrl: z.string(),
  dataUrl: z.string().optional(),
});
const attachments = z.array(attachment).max(30);
const task = z.strictObject({
  title,
  assigneeIds: ids.min(1),
  dueAt: date,
  priority,
  description: text.optional(),
  departmentId: departmentId.optional(),
  projectId: id.optional(),
  workspaceId: workspaceId.optional(),
  ownerId: id.optional(),
  startAt: date.optional(),
  estimateMinutes: z.number().positive().max(MAX_ESTIMATE_MINUTES).optional(),
  color: color.optional(),
  approvalRequired: z.boolean().optional(),
  reviewerId: id.optional(),
  recurrence: recurrence.optional(),
  reminders: reminders.optional(),
});
const createTask = task.extend({
  checklist: z.array(z.object({ id, text: title, done: z.literal(false) })).optional(),
  attachments: attachments.optional(),
  status: z.enum(["todo", "in_progress", "on_hold", "blocked", "completed"]).optional(),
});
const follow = z.strictObject({
  title,
  scheduledAt: date,
  priority,
  description: text.optional(),
  relatedUserId: id.optional(),
  relatedPersonName: personText.optional(),
  ownerId: id.optional(),
  recipientIds: ids.optional(),
  taskId: id.optional(),
  queryId: id.optional(),
  projectId: id.optional(),
  clientName: personText.optional(),
  workspaceId: workspaceId.optional(),
  visibility: z.enum(["shared", "private"]).optional(),
  recurrence: recurrence.optional(),
  reminders: reminders.optional(),
});
const project = z.strictObject({
  name: title,
  workspaceId,
  description: text.optional(),
  managerId: id,
  memberIds: ids,
  startDate: date,
  deadline: date,
  priority,
  color,
  status: z.enum(["planning", "active", "on_hold", "completed"]),
});
const note = z.strictObject({
  title: text,
  body: text,
  color: color.optional(),
  pinned: z.boolean().optional(),
  archived: z.boolean().optional(),
  reminderAt: date.optional(),
});
const user = z.strictObject({
  name: personName,
  title: z.string().trim().max(MAX_JOB_TITLE_LENGTH),
  email: z.string().trim().toLowerCase().email().max(254),
  phone: phone.optional(),
  avatarColor: color,
  departmentId,
  role: z.enum(ROLES.map((role) => role.key)),
  workspaceIds: z
    .array(workspaceId)
    .min(1)
    .max(WORKSPACE_IDS.length)
    .refine((ids) => new Set(ids).size === ids.length),
  managedDepartmentIds: z.array(departmentId),
  access: z.array(z.enum(Object.keys(ACCESS))).optional(),
});
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const hours = z.object({ start: time, end: time });
const taskView = z.enum(["kanban", "list", "calendar", "employee", "department"]);
const category = z.enum(["tasks", "followups", "helpdesk", "approvals", "system"]);
const settings = z
  .strictObject({
    theme: z.enum(["light", "dark", "system"]),
    teamTaskView: taskView,
    myTaskView: taskView,
    sound: z.boolean(),
    browserNotifications: z.boolean(),
    pushPreview: z.boolean(),
    defaultReminder: offset,
    workingHours: hours,
    quietHours: hours.extend({ enabled: z.boolean() }),
    categories: z.record(category, z.boolean()),
    channels: z.record(z.enum(["inApp", "desktop", "mobilePush", "email", "whatsapp"]), z.boolean()),
  })
  .partial();
const organization = z
  .strictObject({
    organization: z.object({
      id,
      name: title,
      logoDataUrl: z
        .string()
        .regex(/^data:image\/(png|jpeg|gif|webp|svg\+xml);base64,/)
        .optional(),
    }),
    timezone: title.refine((tz) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: tz });
        return true;
      } catch {
        return false;
      }
    }),
    accentColor: z.string().regex(/^#[\da-f]{6}$/i),
    timeFormat: z.enum(["12h", "24h"]),
    dateFormat: z.enum(DATE_FORMATS),
    departmentColors: z.record(id, color),
    escalationRules: z.array(
      z.object({
        id,
        afterMinutes: z.number().nonnegative(),
        notify: z.enum(["assignee", "manager", "super_admin"]),
        enabled: z.boolean(),
      }),
    ),
    helpDeskCategories: z
      .array(title)
      .min(1)
      .refine((categories) => new Set(categories).size === categories.length),
    taskDefaults: z.object({ priority, approvalRequired: z.boolean(), dueHour: time }),
  })
  .partial();

const one = z.tuple([id]);
const pair = z.tuple([id, id]);
const body = z.tuple([id, text.trim().min(1)]);
const optText = z.tuple([id, text.optional()]);
const args = {
  createTask: z.tuple([createTask]),
  updateTask: z.tuple([id, task.partial(), z.undefined().optional()]),
  setTaskStatus: z.tuple([id, z.enum(Object.keys(TASK_STATUS))]),
  duplicateTask: one,
  deleteTask: one,
  toggleArchiveTask: one,
  addChecklistItem: body,
  toggleChecklistItem: pair,
  removeChecklistItem: pair,
  setManualProgress: z.tuple([id, z.number().min(0).max(100)]),
  addComment: body,
  addTaskAttachment: z.tuple([id, attachment]),
  removeTaskAttachment: pair,
  submitTask: z.tuple([
    id,
    z.strictObject({ notes: text.trim().min(1), links: z.array(z.url({ protocol: /^https?$/ })), attachments }),
  ]),
  approveTask: optText,
  requestRevision: z.tuple([id, text.trim().min(1), date.optional()]),
  cancelFollowUpsForTask: one,
  startTimer: one,
  pauseTimer: one,
  stopTimer: one,
  addManualTime: z.tuple([id, z.number().positive().max(525600), text.optional(), date.optional()]),
  createFollowUp: z.tuple([follow]),
  updateFollowUp: z.tuple([id, follow]),
  completeFollowUp: optText,
  snoozeFollowUp: z.tuple([id, z.number().positive().max(525600)]),
  snoozeFollowUpUntil: z.tuple([id, date]),
  rescheduleFollowUp: z.tuple([id, date, text.optional()]),
  cancelFollowUp: optText,
  reopenFollowUp: one,
  addFollowUpUpdate: body,
  deleteFollowUp: one,
  submitQuery: z.tuple([
    z.strictObject({
      title,
      description: text.trim().min(1),
      category: title,
      priority,
      relatedTaskId: id.optional(),
      attachments,
    }),
  ]),
  replyToQuery: z.tuple([
    id,
    text.trim().min(1),
    attachments.optional(),
    z.enum(["message", "info_request"]).optional(),
  ]),
  setQueryStatus: z.tuple([id, z.enum(Object.keys(QUERY_STATUS))]),
  setQueryPriority: z.tuple([id, priority]),
  setResolutionDeadline: z.tuple([id, date.optional()]),
  markQueryRead: one,
  addAdminNote: z.tuple([
    z.strictObject({ queryId: id.optional(), subjectUserId: id.optional(), body: text.trim().min(1) }),
  ]),
  deleteAdminNote: one,
  shareQuery: z.tuple([
    id,
    z.strictObject({
      assigneeId: id,
      instructions: text,
      share: z.object({
        title: z.boolean(),
        description: z.boolean(),
        employeeIdentity: z.boolean(),
        category: z.boolean(),
        attachmentIds: ids,
        messageIds: ids,
      }),
    }),
  ]),
  revokeGrant: pair,
  delegateReply: z.tuple([id, id, text.trim().min(1)]),
  createResolutionTask: z.tuple([id, createTask]),
  resolveQuery: optText,
  confirmQueryResolution: one,
  reopenQuery: body,
  archiveQuery: one,
  markNotificationRead: one,
  markAllNotificationsRead: z.tuple([category.optional()]),
  createReminder: z.tuple([z.strictObject({ title, at: date, noteId: id.optional() })]),
  toggleReminderDone: one,
  deleteReminder: one,
  updateReminder: z.tuple([id, z.strictObject({ at: date })]),
  createNote: z.tuple([note]),
  updateNote: z.tuple([id, note.partial()]),
  deleteNote: one,
  createProject: z.tuple([project]),
  updateProject: z.tuple([id, project]),
  deleteProject: one,
  addUser: z.union([z.tuple([user]), z.tuple([user, id])]),
  dismissRegistration: one,
  updateUser: z.tuple([id, user.partial()]),
  setUserStatus: z.tuple([id, z.enum(["active", "inactive"])]),
  setReportedActivity: z.tuple([text]),
  updateUserSettings: z.tuple([settings]),
  updateOrgSettings: z.tuple([organization]),
} satisfies Partial<Record<keyof AppActions, z.ZodType>>;

export const envelope = z.strictObject({
  // Generated record IDs add a prefix and counter and must still fit the ID rule.
  id: id.max(110),
  actor: id,
  name: z.enum(Object.keys(args) as (keyof typeof args)[]),
  workspace: z.union([workspaceId, z.literal("all")]),
  args: z.array(z.unknown()).max(5),
  revision: z.int().nonnegative(),
});

// JSON has no undefined. Null is used for optional fields which were explicitly cleared.
function unpack(value: unknown): unknown {
  if (value === null) return undefined;
  if (Array.isArray(value)) return value.map(unpack);
  if (typeof value === "object") return Object.fromEntries(Object.entries(value!).map(([k, v]) => [k, unpack(v)]));
  return value;
}
export type Operation = z.infer<typeof envelope>;
export function validate(op: Operation): unknown[] {
  return args[op.name].parse(unpack(op.args));
}
