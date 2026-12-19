import type {
  FollowUpStatus,
  PastelKey,
  Priority,
  ProjectStatus,
  QueryCategory,
  QueryStatus,
  ReminderOffset,
  Role,
  TaskStatus,
} from "./types";

export const APP_NAME = "TeamFlow";

export const PASTELS: { key: PastelKey; label: string }[] = [
  { key: "blue", label: "Soft Blue" },
  { key: "lavender", label: "Lavender" },
  { key: "mint", label: "Mint Green" },
  { key: "peach", label: "Soft Peach" },
  { key: "pink", label: "Pastel Pink" },
  { key: "red", label: "Soft Red" },
  { key: "yellow", label: "Soft Yellow" },
  { key: "grey", label: "Neutral Grey" },
];

/** Static class names so Tailwind can see them. */
export const PASTEL_CLASS: Record<PastelKey, string> = {
  blue: "pastel-blue",
  lavender: "pastel-lavender",
  mint: "pastel-mint",
  peach: "pastel-peach",
  pink: "pastel-pink",
  red: "pastel-red",
  yellow: "pastel-yellow",
  grey: "pastel-grey",
};

export const ROLES: Role[] = [
  {
    key: "super_admin",
    label: "Super Admin",
    description: "Business owner with complete organisational control and access to the Private Help Desk.",
    permissions: [
      "task.create",
      "task.assign",
      "task.assignAny",
      "task.delete",
      "task.review",
      "followup.create",
      "followup.forOthers",
      "query.inbox",
      "team.view",
      "team.manage",
      "project.create",
      "approvals.view",
      "reports.view",
      "reports.helpdesk",
      "settings.organization",
      "workspace.all",
      "adminNotes.view",
    ],
  },
  {
    key: "manager",
    label: "Manager",
    description: "Manages assigned departments. No automatic access to private employee queries.",
    permissions: [
      "task.create",
      "task.assign",
      "task.delete",
      "task.review",
      "followup.create",
      "followup.forOthers",
      "query.submit",
      "team.view",
      "project.create",
      "approvals.view",
      "reports.view",
    ],
  },
  {
    key: "employee",
    label: "Employee",
    description: "Works on assigned tasks, tracks time and can privately ask the Super Admin.",
    permissions: ["task.create", "followup.create", "query.submit"],
  },
];

export const TASK_STATUS: Record<TaskStatus, { label: string; dot: string; tone: string }> = {
  todo: { label: "To Do", dot: "bg-fg-3", tone: "text-fg-2 bg-hover" },
  in_progress: { label: "In Progress", dot: "bg-info", tone: "text-info bg-info-soft" },
  on_hold: { label: "On Hold", dot: "bg-warning", tone: "text-warning bg-warning-soft" },
  blocked: { label: "Blocked", dot: "bg-error", tone: "text-error bg-error-soft" },
  submitted: {
    label: "Submitted for Review",
    dot: "bg-[#7c3aed]",
    tone: "text-[#6d28d9] bg-[#f1ebfe] dark:text-[#c4b5fd] dark:bg-[#7c3aed]/20",
  },
  revision: { label: "Revision Required", dot: "bg-warning", tone: "text-warning bg-warning-soft" },
  completed: { label: "Completed", dot: "bg-success", tone: "text-success bg-success-soft" },
  cancelled: { label: "Cancelled", dot: "bg-fg-3", tone: "text-fg-3 bg-hover line-through" },
};

export const TASK_STATUS_ORDER: TaskStatus[] = [
  "todo",
  "in_progress",
  "on_hold",
  "blocked",
  "submitted",
  "revision",
  "completed",
  "cancelled",
];

/** Kanban columns and the statuses each one groups. */
export const KANBAN_COLUMNS: { id: string; label: string; statuses: TaskStatus[]; dropStatus: TaskStatus }[] = [
  { id: "todo", label: "To Do", statuses: ["todo", "on_hold", "blocked"], dropStatus: "todo" },
  { id: "in_progress", label: "In Progress", statuses: ["in_progress", "revision"], dropStatus: "in_progress" },
  { id: "review", label: "In Review", statuses: ["submitted"], dropStatus: "submitted" },
  { id: "completed", label: "Completed", statuses: ["completed"], dropStatus: "completed" },
];

export const PRIORITY: Record<Priority, { label: string; rank: number; className: string }> = {
  urgent: { label: "Urgent", rank: 0, className: "text-brand bg-brand-soft" },
  high: { label: "High", rank: 1, className: "text-warning bg-warning-soft" },
  medium: { label: "Medium", rank: 2, className: "text-info bg-info-soft" },
  low: { label: "Low", rank: 3, className: "text-fg-2 bg-hover" },
};

export const FOLLOWUP_STATUS: Record<FollowUpStatus, string> = {
  pending: "Pending",
  done: "Done",
  cancelled: "Cancelled",
};

export const QUERY_STATUS: Record<QueryStatus, { label: string; tone: string }> = {
  new: { label: "New", tone: "text-brand bg-brand-soft" },
  in_review: { label: "In Review", tone: "text-info bg-info-soft" },
  in_progress: { label: "In Progress", tone: "text-info bg-info-soft" },
  assigned: { label: "Assigned", tone: "text-[#6d28d9] bg-[#f1ebfe] dark:text-[#c4b5fd] dark:bg-[#7c3aed]/20" },
  waiting_employee: { label: "Waiting for Employee", tone: "text-warning bg-warning-soft" },
  resolved: { label: "Resolved", tone: "text-success bg-success-soft" },
  reopened: { label: "Reopened", tone: "text-brand bg-brand-soft" },
  archived: { label: "Archived", tone: "text-fg-3 bg-hover" },
};

export const QUERY_CATEGORIES: QueryCategory[] = [
  "Work-related Doubt",
  "Task Clarification",
  "Technical Issue",
  "Software Access",
  "Resource Requirement",
  "Deadline Extension",
  "Leave or Attendance Query",
  "Workload Concern",
  "Personal or Confidential Matter",
  "Suggestion",
  "Feedback",
  "Other",
];

export const PROJECT_STATUS: Record<ProjectStatus, { label: string; tone: string }> = {
  planning: { label: "Planning", tone: "text-fg-2 bg-hover" },
  active: { label: "Active", tone: "text-info bg-info-soft" },
  on_hold: { label: "On Hold", tone: "text-warning bg-warning-soft" },
  completed: { label: "Completed", tone: "text-success bg-success-soft" },
};

export const REMINDER_OPTIONS: { value: ReminderOffset; label: string }[] = [
  { value: 0, label: "At scheduled time" },
  { value: 5, label: "5 minutes before" },
  { value: 10, label: "10 minutes before" },
  { value: 15, label: "15 minutes before" },
  { value: 30, label: "30 minutes before" },
  { value: 60, label: "1 hour before" },
  { value: 1440, label: "1 day before" },
];

export const SNOOZE_OPTIONS = [
  { minutes: 5, label: "5 minutes" },
  { minutes: 15, label: "15 minutes" },
  { minutes: 30, label: "30 minutes" },
  { minutes: 60, label: "1 hour" },
];

export const PRIVACY_MESSAGE =
  "Your query will be sent privately to the Super Admin. It will not be visible to other staff members unless the admin explicitly shares necessary information to resolve it.";
