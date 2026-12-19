import { DEPARTMENTS } from "./organization";
import { QUERY_CATEGORIES } from "../constants";
import type { OrganizationSettings, UserSettings } from "../types";

export const DEFAULT_USER_SETTINGS: UserSettings = {
  theme: "light",
  teamTaskView: "kanban",
  myTaskView: "list",
  sound: true,
  browserNotifications: true,
  pushPreview: true,
  defaultReminder: 15,
  workingHours: { start: "09:30", end: "18:30" },
  quietHours: { enabled: false, start: "21:00", end: "08:00" },
  categories: { tasks: true, followups: true, helpdesk: true, approvals: true, system: true },
  channels: { inApp: true, desktop: false, mobilePush: false, email: false, whatsapp: false },
};

export const DEFAULT_ORG_SETTINGS: OrganizationSettings = {
  organization: { id: "org_main", name: "My organisation" },
  accentColor: "#E51E25",
  timezone: "Asia/Kolkata",
  timeFormat: "12h",
  dateFormat: "d MMM yyyy",
  departmentColors: Object.fromEntries(DEPARTMENTS.map((d) => [d.id, d.color])),
  escalationRules: [
    { id: "esc_0", afterMinutes: 0, notify: "assignee", enabled: true },
    { id: "esc_15", afterMinutes: 15, notify: "assignee", enabled: true },
    { id: "esc_60", afterMinutes: 60, notify: "manager", enabled: true },
    { id: "esc_1d", afterMinutes: 1440, notify: "super_admin", enabled: true },
  ],
  helpDeskCategories: QUERY_CATEGORIES,
  taskDefaults: { priority: "medium", approvalRequired: false, dueHour: "18:00" },
};
