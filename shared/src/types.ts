/** TeamFlow domain records shared by API validation, reducers and UI. */
export type ID = string;
/** ISO-8601 timestamp in UTC, e.g. 2026-12-12T05:30:00.000Z */
export type ISODate = string;

export type RoleKey = "super_admin" | "manager" | "employee";
export type WorkspaceId = (typeof import("./config/organization").WORKSPACES)[number]["id"];
export type WorkspaceScope = WorkspaceId | "all";

export type PastelKey = "blue" | "lavender" | "mint" | "peach" | "pink" | "red" | "yellow" | "grey";
export const PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export type Priority = (typeof PRIORITIES)[number];

/** Fields every persisted, workspace-scoped record carries. */
export interface BaseRecord {
  id: ID;
  workspaceId: WorkspaceId;
  createdBy: ID;
  createdAt: ISODate;
  updatedAt: ISODate;
}

/* ----------------------------- Organisation ----------------------------- */

export interface Organization {
  id: ID;
  name: string;
  logoDataUrl?: string;
}

export interface RegistrationRequest {
  id: ID;
  name: string;
  email: string;
  createdAt: ISODate;
  hasPassword?: boolean;
  notified?: boolean;
}

export interface Workspace {
  id: WorkspaceId;
  name: string;
  shortName: string;
  color: PastelKey;
}

export interface Department {
  id: ID;
  name: string;
  workspaceIds: WorkspaceId[];
  color: PastelKey;
}

export type Permission =
  | "task.create"
  | "task.assign"
  | "task.assignAny"
  | "task.delete"
  | "task.review"
  | "followup.create"
  | "followup.forOthers"
  | "query.inbox"
  | "query.submit"
  | "team.view"
  | "team.manage"
  | "project.create"
  | "approvals.view"
  | "reports.view"
  | "reports.helpdesk"
  | "settings.organization"
  | "workspace.all"
  | "adminNotes.view";

export interface Role {
  key: RoleKey;
  label: string;
  description: string;
  permissions: Permission[];
}

export const ACCESS = {
  tasks: ["Team Tasks", "View, assign and edit team tasks across assigned workspaces."],
  approvals: ["Approvals", "Review submissions from others and request revisions."],
  directory: ["Team Members", "View profiles and contact information."],
  followups: ["Team follow-ups", "Schedule follow-ups for colleagues."],
  projects: ["Projects", "Create projects and manage projects you lead."],
  reports: ["Reports", "View and export reports for work you can already see."],
} as const;
export type Access = keyof typeof ACCESS;

export interface User {
  pendingActivation?: boolean;
  access?: Access[];
  id: ID;
  name: string;
  email: string;
  phone?: string;
  role: RoleKey;
  title: string;
  departmentId: ID;
  /** Departments a manager is responsible for. */
  managedDepartmentIds: ID[];
  workspaceIds: WorkspaceId[];
  avatarColor: PastelKey;
  joinedAt: ISODate;
  status: "active" | "inactive";
  /** Voluntarily reported status line — never captured automatically. */
  reportedActivity?: string;
  reportedActivityAt?: ISODate;
}

/* --------------------------------- Tasks -------------------------------- */

export type TaskStatus =
  "todo" | "in_progress" | "on_hold" | "blocked" | "submitted" | "revision" | "completed" | "cancelled";

/** Minutes before the scheduled time. 0 = at the scheduled time. */
export type ReminderOffset = 0 | 5 | 10 | 15 | 30 | 60 | 1440;

export interface ReminderConfig {
  offsets: ReminderOffset[];
  /** Optional absolute custom reminder times. */
  customAt: ISODate[];
}

export interface ChecklistItem {
  id: ID;
  text: string;
  done: boolean;
  doneAt?: ISODate;
  doneBy?: ID;
}

export interface Attachment {
  id: ID;
  name: string;
  size: number;
  mime: string;
  downloadUrl?: string;
  dataUrl?: string;
  uploadedBy: ID;
  uploadedAt: ISODate;
}

export interface Comment {
  id: ID;
  authorId: ID;
  body: string;
  mentions: ID[];
  createdAt: ISODate;
}

export interface ActivityLog {
  id: ID;
  actorId: ID;
  action: string;
  detail?: string;
  at: ISODate;
}

export interface TaskAssignment {
  taskId: ID;
  userId: ID;
  isPrimary: boolean;
  assignedBy: ID;
  assignedAt: ISODate;
}

export interface Submission {
  id: ID;
  version: number;
  submittedBy: ID;
  submittedAt: ISODate;
  notes: string;
  links: string[];
  attachments: Attachment[];
}

export interface Approval {
  id: ID;
  submissionId: ID;
  reviewerId: ID;
  decision: "approved" | "revision";
  feedback?: string;
  revisionDueAt?: ISODate;
  at: ISODate;
}

export type RecurrenceFrequency = "daily" | "weekdays" | "weekly" | "monthly" | "selected_days" | "interval";

export interface RecurringRule {
  frequency: RecurrenceFrequency;
  /** 0 = Sunday … 6 = Saturday, used by weekly / selected_days */
  days?: number[];
  /** Used by "interval": repeat every N days. */
  intervalDays?: number;
  endDate?: ISODate;
}

export interface Task extends BaseRecord {
  title: string;
  description?: string;
  status: TaskStatus;
  priority: Priority;
  departmentId: ID;
  projectId?: ID;
  assigneeIds: ID[];
  ownerId: ID;
  startAt?: ISODate;
  dueAt: ISODate;
  estimateMinutes?: number;
  checklist: ChecklistItem[];
  /** Used only when the task has no checklist. */
  manualProgress?: number;
  color?: PastelKey;
  approvalRequired: boolean;
  reviewerId?: ID;
  reminders: ReminderConfig;
  recurrence?: RecurringRule;
  /** For generated occurrences: the series template id. */
  seriesId?: ID;
  archived: boolean;
  attachments: Attachment[];
  comments: Comment[];
  activity: ActivityLog[];
  submissions: Submission[];
  approvals: Approval[];
  /**
   * Set when the Super Admin creates a confidential resolution task from a
   * private query. Only the Super Admin may ever see this link.
   */
  resolutionForQueryId?: ID;
  completedAt?: ISODate;
}

/* ------------------------------- Follow-ups ------------------------------ */

export type FollowUpStatus = "pending" | "done" | "cancelled";

export interface FollowUpEvent {
  id: ID;
  at: ISODate;
  by: ID;
  type: "created" | "snoozed" | "rescheduled" | "completed" | "cancelled" | "update" | "reopened" | "reminded";
  detail?: string;
}

export interface FollowUp extends BaseRecord {
  title: string;
  description?: string;
  /** Original/current planned time. */
  scheduledAt: ISODate;
  /** When snoozed, the follow-up becomes due again at this time. */
  snoozedUntil?: ISODate;
  status: FollowUpStatus;
  priority: Priority;
  ownerId: ID;
  relatedUserId?: ID;
  relatedPersonName?: string;
  taskId?: ID;
  queryId?: ID;
  projectId?: ID;
  clientName?: string;
  recipientIds: ID[];
  reminders: ReminderConfig;
  recurrence?: RecurringRule;
  /** private = owner (and Super Admin); shared = related employee + recipients too. */
  visibility: "private" | "shared";
  history: FollowUpEvent[];
  completedAt?: ISODate;
}

/* ------------------------------ Reminders -------------------------------- */

export interface Reminder extends BaseRecord {
  userId: ID;
  title: string;
  at: ISODate;
  done: boolean;
  noteId?: ID;
}

/* ---------------------------- Notifications ------------------------------ */

export type NotificationType =
  | "task_assigned"
  | "deadline_upcoming"
  | "task_overdue"
  | "followup_due"
  | "followup_missed"
  | "query_new"
  | "query_reply"
  | "query_assigned"
  | "query_deadline"
  | "task_submitted"
  | "task_approved"
  | "revision_requested"
  | "mention"
  | "comment"
  | "reminder"
  | "escalation"
  | "system";

export type NotificationCategory = "tasks" | "followups" | "helpdesk" | "approvals" | "system";

export interface NotificationLink {
  kind: "task" | "followup" | "query" | "project" | "note" | "reminder" | "page";
  id: string;
}

export interface Notification {
  id: ID;
  userId: ID;
  registrationId?: ID;
  type: NotificationType;
  category: NotificationCategory;
  title: string;
  body?: string;
  link?: NotificationLink;
  createdAt: ISODate;
  read: boolean;
  workspaceId?: WorkspaceId;
}

/* ----------------------------- Time tracking ----------------------------- */

export interface TimeEntry {
  id: ID;
  taskId: ID;
  userId: ID;
  workspaceId: WorkspaceId;
  startedAt: ISODate;
  endedAt?: ISODate;
  /** Manual entries record minutes directly. */
  manualMinutes?: number;
  note?: string;
  endReason?: "pause" | "stop";
}

/* ----------------------------- Private help desk ------------------------- */

export type QueryStatus =
  "new" | "in_review" | "in_progress" | "assigned" | "waiting_employee" | "resolved" | "reopened" | "archived";

// Owners can add custom categories after setup.
export type QueryCategory = string;

/** Employee-visible conversation message. Admin-only notes live elsewhere. */
export interface QueryMessage {
  id: ID;
  queryId: ID;
  authorId: ID;
  body: string;
  kind: "message" | "info_request" | "system";
  attachments: Attachment[];
  createdAt: ISODate;
}

export interface QueryAssignment {
  id: ID;
  queryId: ID;
  assigneeId: ID;
  mode: "shared" | "confidential_task";
  assignedBy: ID;
  assignedAt: ISODate;
  taskId?: ID;
}

/** What a delegate is explicitly allowed to see (Option A). */
export interface QueryAccessGrant {
  id: ID;
  queryId: ID;
  grantedTo: ID;
  grantedBy: ID;
  grantedAt: ISODate;
  revokedAt?: ISODate;
  share: {
    title: boolean;
    description: boolean;
    employeeIdentity: boolean;
    category: boolean;
    attachmentIds: ID[];
    messageIds: ID[];
  };
  instructions: string;
  /** Messages the delegate posts back to the Super Admin (never to the employee). */
  delegateReplies: { id: ID; authorId: ID; body: string; at: ISODate }[];
}

export interface QueryHistoryEvent {
  id: ID;
  at: ISODate;
  by: ID;
  action: string;
}

export interface Query extends BaseRecord {
  code: string;
  title: string;
  description: string;
  category: QueryCategory;
  priority: Priority;
  status: QueryStatus;
  /** The employee who submitted the query (query owner). */
  employeeId: ID;
  relatedTaskId?: ID;
  attachments: Attachment[];
  messages: QueryMessage[];
  resolutionDeadline?: ISODate;
  assignments: QueryAssignment[];
  accessGrants: QueryAccessGrant[];
  resolutionTaskIds: ID[];
  history: QueryHistoryEvent[];
  unreadForAdmin: boolean;
  unreadForEmployee: boolean;
  firstResponseAt?: ISODate;
  resolvedAt?: ISODate;
  employeeConfirmedAt?: ISODate;
  reopenReason?: string;
}

/** Confidential management note. Never merged into employee-visible data. */
export interface PrivateAdminNote {
  id: ID;
  authorId: ID;
  /** Exactly one subject: a query or an employee profile. */
  queryId?: ID;
  subjectUserId?: ID;
  body: string;
  createdAt: ISODate;
}

/* -------------------------------- Projects ------------------------------- */

export type ProjectStatus = "planning" | "active" | "on_hold" | "completed";

export interface Project extends BaseRecord {
  name: string;
  description?: string;
  managerId: ID;
  memberIds: ID[];
  startDate: ISODate;
  deadline: ISODate;
  priority: Priority;
  status: ProjectStatus;
  color: PastelKey;
  attachments: Attachment[];
}

/* --------------------------------- Notes --------------------------------- */

export interface Note extends BaseRecord {
  userId: ID;
  title: string;
  body: string;
  color: PastelKey;
  pinned: boolean;
  archived: boolean;
  reminderAt?: ISODate;
}

/* -------------------------------- Settings ------------------------------- */

export type ThemePreference = "light" | "dark" | "system";
export type TaskView = "kanban" | "list" | "calendar" | "employee" | "department";

export interface UserSettings {
  theme: ThemePreference;
  teamTaskView: TaskView;
  myTaskView: TaskView;
  sound: boolean;
  browserNotifications: boolean;
  /** Show the sender and message in device alerts, like a chat app. Older settings omit it (on). */
  pushPreview?: boolean;
  defaultReminder: ReminderOffset;
  workingHours: { start: string; end: string };
  quietHours: { enabled: boolean; start: string; end: string };
  categories: Record<NotificationCategory, boolean>;
  channels: { inApp: boolean; desktop: boolean; mobilePush: boolean; email: boolean; whatsapp: boolean };
}

export interface EscalationRule {
  id: ID;
  /** Minutes after the deadline. 0 = at deadline. */
  afterMinutes: number;
  notify: "assignee" | "manager" | "super_admin";
  enabled: boolean;
}

export const DATE_FORMATS = ["d MMM yyyy", "dd/MM/yyyy", "MM/dd/yyyy"] as const;

export interface OrganizationSettings {
  organization: Organization;
  accentColor: string;
  timezone: string;
  timeFormat: "12h" | "24h";
  dateFormat: (typeof DATE_FORMATS)[number];
  departmentColors: Record<ID, PastelKey>;
  escalationRules: EscalationRule[];
  helpDeskCategories: QueryCategory[];
  taskDefaults: { priority: Priority; approvalRequired: boolean; dueHour: string };
}
