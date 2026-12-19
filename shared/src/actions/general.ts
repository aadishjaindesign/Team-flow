import { DEFAULT_USER_SETTINGS, DEFAULT_ORG_SETTINGS } from "../config/defaults";
import { uid } from "./ids";
import { currentWorkspaceFor, nowISO } from "./helpers";
import type { AppActions, AppData, SetState } from "./types";

export const STORE_VERSION = 3;

function closeRegistration(s: AppData, id?: string) {
  if (!id) return;
  s.registrationRequests = s.registrationRequests.filter((r) => r.id !== id);
  for (const alert of s.notifications) {
    if (alert.registrationId === id) alert.read = true;
  }
}

export function emptyData(): AppData {
  return {
    users: [],
    registrationRequests: [],
    tasks: [],
    followUps: [],
    projects: [],
    notifications: [],
    timeEntries: [],
    queries: [],
    reminders: [],
    adminNotes: [],
    notes: [],
    orgSettings: DEFAULT_ORG_SETTINGS,
    userSettings: {},
    queryCounter: 0,
    version: STORE_VERSION,
    currentUserId: "",
    workspace: "all",
    sidebarCollapsed: false,
    firedReminderKeys: {},
  };
}

export function createGeneralSlice(
  set: SetState,
): Pick<
  AppActions,
  | "setWorkspace"
  | "toggleSidebar"
  | "markNotificationRead"
  | "markAllNotificationsRead"
  | "createReminder"
  | "toggleReminderDone"
  | "deleteReminder"
  | "updateReminder"
  | "createNote"
  | "updateNote"
  | "deleteNote"
  | "createProject"
  | "updateProject"
  | "deleteProject"
  | "addUser"
  | "dismissRegistration"
  | "updateUser"
  | "setUserStatus"
  | "setReportedActivity"
  | "updateUserSettings"
  | "updateOrgSettings"
> {
  return {
    setWorkspace: (ws) =>
      set((s) => {
        s.workspace = ws;
      }),

    toggleSidebar: () =>
      set((s) => {
        s.sidebarCollapsed = !s.sidebarCollapsed;
      }),

    /* ----------------------------- notifications ---------------------------- */
    markNotificationRead: (id) =>
      set((s) => {
        const n = s.notifications.find((x) => x.id === id);
        if (n) n.read = true;
      }),

    markAllNotificationsRead: (category) =>
      set((s) => {
        s.notifications.forEach((n) => {
          if (n.userId === s.currentUserId && (!category || n.category === category)) n.read = true;
        });
      }),

    /* ------------------------------- reminders ------------------------------ */
    createReminder: (input) => {
      const id = uid("rem");
      set((s) => {
        const ts = nowISO();
        s.reminders.unshift({
          id,
          workspaceId: currentWorkspaceFor(s),
          createdBy: s.currentUserId,
          createdAt: ts,
          updatedAt: ts,
          userId: s.currentUserId,
          title: input.title.trim(),
          at: input.at,
          done: false,
          noteId: input.noteId,
        });
      });
      return id;
    },
    toggleReminderDone: (id) =>
      set((s) => {
        const r = s.reminders.find((x) => x.id === id);
        if (r) {
          r.done = !r.done;
          r.updatedAt = nowISO();
        }
      }),
    deleteReminder: (id) =>
      set((s) => {
        s.reminders = s.reminders.filter((r) => r.id !== id);
      }),
    updateReminder: (id, patch) =>
      set((s) => {
        const r = s.reminders.find((x) => x.id === id);
        if (r) Object.assign(r, patch, { updatedAt: nowISO() });
      }),

    /* --------------------------------- notes -------------------------------- */
    createNote: (input) => {
      const id = uid("note");
      set((s) => {
        const ts = nowISO();
        s.notes.unshift({
          workspaceId: currentWorkspaceFor(s),
          color: "yellow",
          pinned: false,
          archived: false,
          ...input,
          id,
          userId: s.currentUserId,
          createdBy: s.currentUserId,
          createdAt: ts,
          updatedAt: ts,
        });
      });
      return id;
    },
    updateNote: (id, patch) =>
      set((s) => {
        const n = s.notes.find((x) => x.id === id && x.userId === s.currentUserId);
        if (n) Object.assign(n, patch, { updatedAt: nowISO() });
      }),
    deleteNote: (id) =>
      set((s) => {
        s.notes = s.notes.filter((n) => !(n.id === id && n.userId === s.currentUserId));
      }),

    /* ------------------------------- projects ------------------------------- */
    createProject: (input) => {
      const id = uid("proj");
      set((s) => {
        const ts = nowISO();
        s.projects.unshift({ ...input, id, createdBy: s.currentUserId, createdAt: ts, updatedAt: ts, attachments: [] });
      });
      return id;
    },
    updateProject: (id, patch) =>
      set((s) => {
        const p = s.projects.find((x) => x.id === id);
        if (p) Object.assign(p, patch, { updatedAt: nowISO() });
      }),
    deleteProject: (id) =>
      set((s) => {
        s.projects = s.projects.filter((p) => p.id !== id);
        s.tasks.forEach((t) => {
          if (t.projectId === id) t.projectId = undefined;
        });
      }),

    /* --------------------------------- team --------------------------------- */
    dismissRegistration: (id) => set((s) => closeRegistration(s, id)),
    addUser: (input, requestId) => {
      const id = uid("u");
      set((s) => {
        const request = s.registrationRequests.find((r) => r.email === input.email);
        const approved = request?.hasPassword && request.id === requestId;
        s.users.push({
          ...input,
          id,
          joinedAt: input.joinedAt ?? nowISO(),
          status: "active",
          ...(!approved && { pendingActivation: true }),
        });
        closeRegistration(s, request?.id);
      });
      return id;
    },
    updateUser: (id, patch) =>
      set((s) => {
        const u = s.users.find((x) => x.id === id);
        if (u && patch.email && patch.email !== u.email) {
          u.pendingActivation = true;
          closeRegistration(s, s.registrationRequests.find((r) => r.email === patch.email)?.id);
        }
        if (u) Object.assign(u, patch);
      }),
    setUserStatus: (id, status) =>
      set((s) => {
        const u = s.users.find((x) => x.id === id);
        if (u) u.status = status;
      }),
    setReportedActivity: (text) =>
      set((s) => {
        const u = s.users.find((x) => x.id === s.currentUserId);
        if (u) {
          u.reportedActivity = text.trim() || undefined;
          u.reportedActivityAt = text.trim() ? nowISO() : undefined;
        }
      }),

    /* ------------------------------- settings ------------------------------- */
    updateUserSettings: (patch) =>
      set((s) => {
        const cur = s.userSettings[s.currentUserId] ?? DEFAULT_USER_SETTINGS;
        s.userSettings[s.currentUserId] = { ...cur, ...patch };
      }),
    updateOrgSettings: (patch) =>
      set((s) => {
        s.orgSettings = { ...s.orgSettings, ...patch };
      }),
  };
}
