"use client";

import { create } from "zustand";
import type { FollowUpInput, TaskInput } from "@shared/actions/types";
import type { ID, Note, Priority, QueryCategory } from "@shared/types";

export interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "default";
  onConfirm: () => void;
  onCancel?: () => void;
}

export interface TaskFormState {
  open: boolean;
  editId?: ID;
  initial?: Partial<TaskInput>;
  /** Creating a confidential resolution task from a private query. */
  resolutionForQueryId?: ID;
  title?: string;
}

interface UIState {
  taskForm: TaskFormState;
  followUpForm: { open: boolean; editId?: ID; initial?: Partial<FollowUpInput> };
  queryForm: {
    open: boolean;
    initial?: { relatedTaskId?: ID; category?: QueryCategory; priority?: Priority; title?: string };
  };
  reminderForm: { open: boolean; initial?: { title?: string; at?: string; noteId?: ID } };
  noteForm: { open: boolean; editId?: ID; initial?: Partial<Note> };
  projectForm: { open: boolean; editId?: ID };
  submitWorkTaskId?: ID;
  reviewTaskId?: ID;
  openTaskId?: ID;
  openFollowUpId?: ID;
  rescheduleFollowUpId?: ID;
  rescheduleMode: "reschedule" | "snooze";
  searchOpen: boolean;
  quickCreateOpen: boolean;
  mobileNavOpen: boolean;
  /** Follow-up ids currently shown as due popups. */
  alerts: { followUpId: ID; key: string }[];
  confirm?: ConfirmOptions;

  openTaskForm: (s?: Omit<TaskFormState, "open">) => void;
  closeTaskForm: () => void;
  openFollowUpForm: (s?: { editId?: ID; initial?: Partial<FollowUpInput> }) => void;
  closeFollowUpForm: () => void;
  openQueryForm: (initial?: UIState["queryForm"]["initial"]) => void;
  closeQueryForm: () => void;
  openReminderForm: (initial?: UIState["reminderForm"]["initial"]) => void;
  closeReminderForm: () => void;
  openNoteForm: (s?: { editId?: ID; initial?: Partial<Note> }) => void;
  closeNoteForm: () => void;
  openProjectForm: (editId?: ID) => void;
  closeProjectForm: () => void;
  setSubmitWork: (id?: ID) => void;
  setReviewTask: (id?: ID) => void;
  openTask: (id?: ID) => void;
  openFollowUp: (id?: ID) => void;
  setReschedule: (id?: ID, mode?: "reschedule" | "snooze") => void;
  setSearchOpen: (v: boolean) => void;
  setQuickCreateOpen: (v: boolean) => void;
  setMobileNavOpen: (v: boolean) => void;
  pushAlert: (a: { followUpId: ID; key: string }) => void;
  dismissAlert: (followUpId: ID) => void;
  askConfirm: (o: ConfirmOptions) => void;
  closeConfirm: () => void;
}

export const useUI = create<UIState>()((set) => ({
  taskForm: { open: false },
  followUpForm: { open: false },
  queryForm: { open: false },
  reminderForm: { open: false },
  noteForm: { open: false },
  projectForm: { open: false },
  searchOpen: false,
  rescheduleMode: "reschedule",
  quickCreateOpen: false,
  mobileNavOpen: false,
  alerts: [],

  openTaskForm: (s) => set({ taskForm: { open: true, ...s } }),
  closeTaskForm: () => set({ taskForm: { open: false } }),
  openFollowUpForm: (s) => set({ followUpForm: { open: true, ...s } }),
  closeFollowUpForm: () => set({ followUpForm: { open: false } }),
  openQueryForm: (initial) => set({ queryForm: { open: true, initial } }),
  closeQueryForm: () => set({ queryForm: { open: false } }),
  openReminderForm: (initial) => set({ reminderForm: { open: true, initial } }),
  closeReminderForm: () => set({ reminderForm: { open: false } }),
  openNoteForm: (s) => set({ noteForm: { open: true, ...s } }),
  closeNoteForm: () => set({ noteForm: { open: false } }),
  openProjectForm: (editId) => set({ projectForm: { open: true, editId } }),
  closeProjectForm: () => set({ projectForm: { open: false } }),
  setSubmitWork: (id) => set({ submitWorkTaskId: id }),
  setReviewTask: (id) => set({ reviewTaskId: id }),
  openTask: (id) => set({ openTaskId: id }),
  openFollowUp: (id) => set({ openFollowUpId: id }),
  setReschedule: (id, mode = "reschedule") => set({ rescheduleFollowUpId: id, rescheduleMode: mode }),
  setSearchOpen: (v) => set({ searchOpen: v }),
  setQuickCreateOpen: (v) => set({ quickCreateOpen: v }),
  setMobileNavOpen: (v) => set({ mobileNavOpen: v }),
  pushAlert: (a) =>
    set((s) => (s.alerts.some((x) => x.followUpId === a.followUpId) ? s : { alerts: [...s.alerts, a].slice(-4) })),
  dismissAlert: (followUpId) => set((s) => ({ alerts: s.alerts.filter((a) => a.followUpId !== followUpId) })),
  askConfirm: (o) => set({ confirm: o }),
  closeConfirm: () => set({ confirm: undefined }),
}));
