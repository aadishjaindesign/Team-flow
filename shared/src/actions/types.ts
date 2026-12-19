import type {
  Attachment,
  FollowUp,
  ID,
  ISODate,
  Note,
  NotificationCategory,
  Notification,
  OrganizationSettings,
  Priority,
  Project,
  Query,
  PrivateAdminNote,
  TimeEntry,
  QueryAccessGrant,
  QueryCategory,
  QueryStatus,
  Reminder,
  RegistrationRequest,
  Task,
  TaskStatus,
  User,
  UserSettings,
  WorkspaceScope,
} from "../types";

export interface WorkspaceData {
  users: User[];
  registrationRequests: RegistrationRequest[];
  projects: Project[];
  tasks: Task[];
  followUps: FollowUp[];
  reminders: Reminder[];
  notifications: Notification[];
  timeEntries: TimeEntry[];
  queries: Query[];
  adminNotes: PrivateAdminNote[];
  notes: Note[];
  orgSettings: OrganizationSettings;
  userSettings: Record<string, UserSettings>;
  queryCounter: number;
}

export interface AppData extends WorkspaceData {
  version: number;
  currentUserId: ID;
  workspace: WorkspaceScope;
  sidebarCollapsed: boolean;
  /** Reminder keys already delivered — prevents duplicate reminders. */
  firedReminderKeys: Record<string, ISODate>;
  lastEngineRunAt?: ISODate;
}

export type TaskInput = Partial<Omit<Task, "id" | "createdAt" | "updatedAt" | "createdBy">> &
  Pick<Task, "title" | "assigneeIds" | "dueAt" | "priority">;

export type FollowUpInput = Partial<Omit<FollowUp, "id" | "createdAt" | "updatedAt" | "createdBy" | "history">> &
  Pick<FollowUp, "title" | "scheduledAt" | "priority">;

export interface QueryInput {
  title: string;
  description: string;
  category: QueryCategory;
  priority: Priority;
  relatedTaskId?: ID;
  attachments: Attachment[];
}

export interface SubmissionInput {
  notes: string;
  links: string[];
  attachments: Attachment[];
}

export type EngineNotification = Omit<Notification, "id" | "createdAt" | "read">;

export interface AppActions {
  /* session */
  setWorkspace: (ws: WorkspaceScope) => void;
  toggleSidebar: () => void;

  /* tasks */
  createTask: (input: TaskInput) => ID;
  updateTask: (id: ID, patch: Partial<Task>, action?: string) => void;
  setTaskStatus: (id: ID, status: TaskStatus) => void;
  duplicateTask: (id: ID) => ID | undefined;
  deleteTask: (id: ID) => void;
  toggleArchiveTask: (id: ID) => void;
  addChecklistItem: (taskId: ID, text: string) => void;
  toggleChecklistItem: (taskId: ID, itemId: ID) => void;
  removeChecklistItem: (taskId: ID, itemId: ID) => void;
  setManualProgress: (taskId: ID, value: number) => void;
  addComment: (taskId: ID, body: string) => void;
  addTaskAttachment: (taskId: ID, attachment: Attachment) => void;
  removeTaskAttachment: (taskId: ID, attachmentId: ID) => void;
  submitTask: (taskId: ID, input: SubmissionInput) => void;
  approveTask: (taskId: ID, feedback?: string) => void;
  requestRevision: (taskId: ID, feedback: string, revisionDueAt?: ISODate) => void;
  cancelFollowUpsForTask: (taskId: ID) => void;

  /* time tracking */
  startTimer: (taskId: ID) => { stoppedTaskId?: ID };
  pauseTimer: (taskId: ID) => void;
  stopTimer: (taskId: ID) => void;
  addManualTime: (taskId: ID, minutes: number, note?: string, at?: ISODate) => void;

  /* follow-ups */
  createFollowUp: (input: FollowUpInput) => ID;
  updateFollowUp: (id: ID, patch: Partial<FollowUp>) => void;
  completeFollowUp: (id: ID, note?: string) => void;
  snoozeFollowUp: (id: ID, minutes: number) => void;
  snoozeFollowUpUntil: (id: ID, until: ISODate) => void;
  rescheduleFollowUp: (id: ID, at: ISODate, reason?: string) => void;
  cancelFollowUp: (id: ID, reason?: string) => void;
  reopenFollowUp: (id: ID) => void;
  addFollowUpUpdate: (id: ID, text: string) => void;
  deleteFollowUp: (id: ID) => void;

  /* help desk */
  submitQuery: (input: QueryInput) => { id: ID; code: string };
  replyToQuery: (queryId: ID, body: string, attachments?: Attachment[], kind?: "message" | "info_request") => void;
  setQueryStatus: (queryId: ID, status: QueryStatus) => void;
  setQueryPriority: (queryId: ID, priority: Priority) => void;
  setResolutionDeadline: (queryId: ID, at?: ISODate) => void;
  markQueryRead: (queryId: ID) => void;
  addAdminNote: (input: { queryId?: ID; subjectUserId?: ID; body: string }) => void;
  deleteAdminNote: (id: ID) => void;
  shareQuery: (queryId: ID, input: { assigneeId: ID; share: QueryAccessGrant["share"]; instructions: string }) => void;
  revokeGrant: (queryId: ID, grantId: ID) => void;
  delegateReply: (queryId: ID, grantId: ID, body: string) => void;
  createResolutionTask: (queryId: ID, input: TaskInput) => ID;
  resolveQuery: (queryId: ID, message?: string) => void;
  confirmQueryResolution: (queryId: ID) => void;
  reopenQuery: (queryId: ID, reason: string) => void;
  archiveQuery: (queryId: ID) => void;

  /* notifications */
  markNotificationRead: (id: ID) => void;
  markAllNotificationsRead: (category?: NotificationCategory) => void;

  /* reminders */
  createReminder: (input: { title: string; at: ISODate; noteId?: ID }) => ID;
  toggleReminderDone: (id: ID) => void;
  deleteReminder: (id: ID) => void;
  updateReminder: (id: ID, patch: Partial<Reminder>) => void;

  /* notes */
  createNote: (input: Partial<Note> & { title: string; body: string }) => ID;
  updateNote: (id: ID, patch: Partial<Note>) => void;
  deleteNote: (id: ID) => void;

  /* projects */
  createProject: (input: Omit<Project, "id" | "createdAt" | "updatedAt" | "createdBy" | "attachments">) => ID;
  updateProject: (id: ID, patch: Partial<Project>) => void;
  deleteProject: (id: ID) => void;

  /* team */
  dismissRegistration: (id: ID) => void;
  addUser: (input: Omit<User, "id" | "joinedAt" | "status"> & { joinedAt?: ISODate }, requestId?: ID) => ID;
  updateUser: (id: ID, patch: Partial<User>) => void;
  setUserStatus: (id: ID, status: User["status"]) => void;
  setReportedActivity: (text: string) => void;

  /* settings */
  updateUserSettings: (patch: Partial<UserSettings>) => void;
  updateOrgSettings: (patch: Partial<OrganizationSettings>) => void;
}

export type AppState = AppData & AppActions;
export type SetState = (fn: (s: AppState) => void) => void;
export type GetState = () => AppState;
