import { beforeEach, describe, expect, it } from "vitest";
import { workflowData } from "./fixtures";
import { createActions } from "@shared/actions";
import type { AppState } from "@shared/actions/types";
import { canViewFollowUp, canViewQuery, canViewTask, activeGrantFor, sharedQueryView } from "@shared/permissions";
import { recordReminders, runReminderEngine } from "../src/reminder-engine";

// Only tests can switch identities without signing in.
let state: AppState;
const st = () => state;
function as(id: string) {
  state.currentUserId = id;
  const { workspaceIds } = user(id);
  state.workspace = workspaceIds.length === 1 ? workspaceIds[0] : "all";
}
const user = (id: string) => st().users.find((u) => u.id === id)!;
const notifFor = (id: string) => st().notifications.filter((n) => n.userId === id);
const engine = (now: Date) =>
  runReminderEngine({
    now,
    tasks: st().tasks,
    followUps: st().followUps,
    reminders: st().reminders,
    notes: st().notes,
    queries: st().queries,
    users: st().users,
    orgSettings: st().orgSettings,
    firedKeys: st().firedReminderKeys,
    lastRunAt: st().lastEngineRunAt,
  });

beforeEach(() => {
  state = { ...workflowData(), ...createActions((change) => change(state), st) };
});

describe("Test 1 — task management & approval", () => {
  it("admin assigns, employee works and submits, admin approves", () => {
    const due = new Date(Date.now() + 3 * 3600_000).toISOString();
    const id = st().createTask({
      title: "Design Diwali offer banner",
      assigneeIds: ["designer"],
      dueAt: due,
      priority: "high",
      approvalRequired: true,
      checklist: [{ id: "c1", text: "Draft", done: false }],
    });
    expect(notifFor("designer").some((n) => n.type === "task_assigned" && n.link?.id === id)).toBe(true);

    as("designer");
    st().startTimer(id);
    let t = st().tasks.find((x) => x.id === id)!;
    expect(t.status).toBe("in_progress");
    st().toggleChecklistItem(id, "c1");
    st().stopTimer(id);
    st().submitTask(id, { notes: "Banner ready", links: [], attachments: [] });
    t = st().tasks.find((x) => x.id === id)!;
    expect(t.status).toBe("submitted");
    expect(t.submissions).toHaveLength(1);
    expect(notifFor("admin").some((n) => n.type === "task_submitted" && n.link?.id === id)).toBe(true);

    as("admin");
    st().approveTask(id, "Great");
    t = st().tasks.find((x) => x.id === id)!;
    expect(t.status).toBe("completed");
    expect(t.approvals.at(-1)?.decision).toBe("approved");
    expect(notifFor("designer").some((n) => n.type === "task_approved")).toBe(true);
  });

  it("revision loop keeps versions", () => {
    as("designer");
    st().submitTask("t_brochure", { notes: "v2 with QR code", links: [], attachments: [] });
    as("admin");
    st().requestRevision("t_brochure", "Make the QR bigger");
    const t = st().tasks.find((x) => x.id === "t_brochure")!;
    expect(t.status).toBe("revision");
    expect(t.submissions.map((s) => s.version)).toEqual([1, 2]);
  });

  it("only one timer runs at a time", () => {
    as("developer");
    st().startTimer("t_site_build");
    const res = st().startTimer("t_course_site");
    expect(res.stoppedTaskId).toBe("t_site_build");
    expect(st().timeEntries.filter((e) => e.userId === "developer" && !e.endedAt)).toHaveLength(1);
  });
});

describe("Test 2 — status changes", () => {
  it("records activity history on status change", () => {
    st().setTaskStatus("t_course_site", "in_progress");
    const t = st().tasks.find((x) => x.id === "t_course_site")!;
    expect(t.status).toBe("in_progress");
    expect(t.activity[0]!.action).toContain("In Progress");
  });
  it("completing a recurring task creates an independent next occurrence", () => {
    const before = st().tasks.filter((t) => (t.seriesId ?? t.id) === "t_gmb").length;
    st().setTaskStatus("t_gmb", "completed");
    const series = st().tasks.filter((t) => (t.seriesId ?? t.id) === "t_gmb");
    expect(series.length).toBe(before + 1);
    const next = series.find((t) => t.id !== "t_gmb")!;
    expect(next.status).toBe("todo");
    expect(next.checklist.every((c) => !c.done)).toBe(true);
  });
});

describe("Test 3 — scheduled follow-up with snooze", () => {
  it("fires once, snoozes, fires again, completes", () => {
    const at = new Date(Date.now() + 60_000).toISOString();
    const id = st().createFollowUp({
      title: "Check banner",
      scheduledAt: at,
      priority: "high",
      reminders: { offsets: [0], customAt: [] },
    });
    st().lastEngineRunAt = new Date().toISOString();

    const t1 = new Date(Date.now() + 90_000);
    let r = engine(t1);
    expect(r.popups.map((p) => p.followUpId)).toContain(id);
    recordReminders(st(), r, t1);
    expect(engine(t1).popups.map((p) => p.followUpId)).not.toContain(id); // no duplicates

    // Snoozing before the follow-up is due moves it 5 minutes after its own time.
    st().snoozeFollowUp(id, 5);
    expect(engine(new Date(Date.now() + 5 * 60_000 + 30_000)).popups.map((p) => p.followUpId)).not.toContain(id);
    const t2 = new Date(Date.now() + 60_000 + 5 * 60_000 + 30_000);
    r = engine(t2);
    expect(r.popups.map((p) => p.followUpId)).toContain(id);

    st().completeFollowUp(id);
    const f = st().followUps.find((x) => x.id === id)!;
    expect(f.status).toBe("done");
    expect(f.history.map((h) => h.type)).toEqual(expect.arrayContaining(["created", "snoozed", "completed"]));
  });
  it("snooze never moves a follow-up earlier", () => {
    const later = Date.now() + 47 * 60_000;
    const id = st().createFollowUp({
      title: "Call printing vendor",
      scheduledAt: new Date(later).toISOString(),
      priority: "medium",
      reminders: { offsets: [0], customAt: [] },
    });
    const f = () => st().followUps.find((x) => x.id === id)!;
    st().snoozeFollowUp(id, 5);
    expect(Date.parse(f().snoozedUntil!)).toBe(later + 5 * 60_000);
    // A second snooze adds to the snoozed time.
    st().snoozeFollowUp(id, 5);
    expect(Date.parse(f().snoozedUntil!)).toBe(later + 10 * 60_000);

    // An overdue follow-up is snoozed from now.
    const overdue = st().createFollowUp({
      title: "Send invoice",
      scheduledAt: new Date(Date.now() - 10 * 60_000).toISOString(),
      priority: "medium",
      reminders: { offsets: [0], customAt: [] },
    });
    const before = Date.now();
    st().snoozeFollowUp(overdue, 5);
    const until = Date.parse(st().followUps.find((x) => x.id === overdue)!.snoozedUntil!);
    expect(until).toBeGreaterThanOrEqual(before + 5 * 60_000);
    expect(until).toBeLessThanOrEqual(Date.now() + 5 * 60_000);
  });
  it("rescheduling makes old reminders obsolete", () => {
    const at = new Date(Date.now() + 60_000).toISOString();
    const id = st().createFollowUp({
      title: "Moved",
      scheduledAt: at,
      priority: "medium",
      reminders: { offsets: [0], customAt: [] },
    });
    st().rescheduleFollowUp(id, new Date(Date.now() + 3 * 3600_000).toISOString());
    st().lastEngineRunAt = new Date().toISOString();
    expect(engine(new Date(Date.now() + 120_000)).popups.map((p) => p.followUpId)).not.toContain(id);
  });
});

describe("Test 4 — private employee query", () => {
  it("only the employee and the Super Admin can see it", () => {
    as("requester");
    const { id } = st().submitQuery({
      title: "Salary slip issue",
      description: "My November salary slip is missing.",
      category: "Personal or Confidential Matter",
      priority: "high",
      attachments: [],
    });
    expect(notifFor("admin").some((n) => n.type === "query_new" && n.link?.id === id)).toBe(true);
    const q = st().queries.find((x) => x.id === id)!;
    expect(canViewQuery(user("requester"), q)).toBe(true);
    expect(canViewQuery(user("admin"), q)).toBe(true);
    for (const other of ["manager", "designer", "developer", "colleague"])
      expect(canViewQuery(user(other), q)).toBe(false);
    // no other user received any notification about it
    expect(st().notifications.filter((n) => n.link?.id === id && n.userId !== "admin")).toHaveLength(0);

    as("admin");
    st().replyToQuery(id, "Checking with accounts.");
    expect(notifFor("requester").some((n) => n.type === "query_reply" && n.link?.id === id)).toBe(true);
    as("requester");
    st().replyToQuery(id, "Thank you sir");
    expect(st().queries.find((x) => x.id === id)!.messages).toHaveLength(2);
  });
});

describe("Test 5 — confidential delegation", () => {
  it("resolution task reveals nothing about the original query", () => {
    as("editor");
    const { id } = st().submitQuery({
      title: "Premiere crash again",
      description: "Crashes on export",
      category: "Technical Issue",
      priority: "high",
      attachments: [],
    });
    as("admin");
    const taskId = st().createResolutionTask(id, {
      title: "Fix editing workstation",
      assigneeIds: ["developer"],
      dueAt: new Date(Date.now() + 3600_000).toISOString(),
      priority: "high",
    });
    const task = st().tasks.find((t) => t.id === taskId)!;
    const q = st().queries.find((x) => x.id === id)!;
    expect(canViewTask(user("developer"), task)).toBe(true);
    expect(canViewQuery(user("developer"), q)).toBe(false);
    expect(activeGrantFor(user("developer"), q)).toBeUndefined();
    const assigneeNotification = notifFor("developer").find((n) => n.link?.id === taskId)!;
    expect(JSON.stringify(assigneeNotification)).not.toMatch(/Premiere|editor|crash/i);
    // managers can't see confidential resolution tasks
    expect(canViewTask(user("manager"), task)).toBe(false);

    as("developer");
    st().setTaskStatus(taskId, "completed");
    const after = st().queries.find((x) => x.id === id)!;
    expect(after.status).not.toBe("resolved"); // never auto-closed
    expect(notifFor("admin").some((n) => n.link?.id === id && n.title.includes("Resolution task completed"))).toBe(
      true,
    );

    as("admin");
    st().resolveQuery(id, "Fixed — RAM upgraded.");
    as("editor");
    st().confirmQueryResolution(id);
    expect(st().queries.find((x) => x.id === id)!.employeeConfirmedAt).toBeTruthy();
  });

  it("option A shares only selected fields", () => {
    as("admin");
    st().shareQuery("q_guidelines", {
      assigneeId: "manager",
      share: {
        title: true,
        description: false,
        employeeIdentity: false,
        category: false,
        attachmentIds: [],
        messageIds: [],
      },
      instructions: "Clarify brand red usage",
    });
    const q = st().queries.find((x) => x.id === "q_guidelines")!;
    const g = activeGrantFor(user("manager"), q)!;
    const view = sharedQueryView(q, g);
    expect(view.title).toBe(q.title);
    expect(view.description).toBeUndefined();
    expect(view.employeeId).toBeUndefined();
    expect(canViewQuery(user("manager"), q)).toBe(false);
  });
});

describe("Test 6 — private admin notes", () => {
  it("never create notifications and are admin-only", () => {
    const before = st().notifications.length;
    st().addAdminNote({ queryId: "q_workload", body: "Consider hiring a second editor" });
    expect(st().notifications.length).toBe(before);
    as("editor");
    st().addAdminNote({ queryId: "q_workload", body: "should be rejected" });
    expect(st().adminNotes.some((n) => n.body === "should be rejected")).toBe(false);
  });
  it("query follow-ups stay private to the Super Admin", () => {
    const f = st().followUps.find((x) => x.id === "f_query_ws")!;
    expect(canViewFollowUp(user("admin"), f)).toBe(true);
    expect(canViewFollowUp(user("editor"), f)).toBe(false);
    expect(canViewFollowUp(user("developer"), f)).toBe(false);
  });
});

describe("Notification recipients and duplicate prevention", () => {
  it("sends one alert per recipient for combined changes, status and mentions", () => {
    as("admin");
    const dueAt = new Date(Date.now() + 3600000).toISOString();
    const patch = { dueAt, priority: "high" as const, assigneeIds: ["developer", "designer"] };
    state.updateTask("t_site_build", patch);
    state.updateTask("t_site_build", patch);
    expect(notifFor("developer")).toHaveLength(1);
    expect(notifFor("designer")).toHaveLength(1);
    expect(notifFor("designer")[0].type).toBe("task_assigned");
    state.addComment("t_site_build", "@designer please check");
    expect(notifFor("designer")).toHaveLength(2);
    expect(notifFor("developer")).toHaveLength(2);
    expect(notifFor("admin")).toHaveLength(0);
    as("developer");
    state.setTaskStatus("t_site_build", "in_progress");
    state.setTaskStatus("t_site_build", "in_progress");
    expect(notifFor("admin")).toHaveLength(1);
    expect(notifFor("designer")).toHaveLength(3);
    expect(notifFor("developer")).toHaveLength(2);
  });

  it("merges simultaneous custom, offset and escalation alerts while recording every fired key", () => {
    const now = new Date();
    const task = state.tasks.find((t) => t.id === "t_site_build")!;
    task.dueAt = now.toISOString();
    task.reminders = { offsets: [0, 0], customAt: [task.dueAt, task.dueAt] };
    const result = engine(now);
    const matching = result.notifications.filter((n) => n.link?.id === task.id && n.userId === "developer");
    expect(matching).toHaveLength(1);
    const keys = result.firedKeys.filter((k) => k.includes(task.id));
    expect(keys).toHaveLength(3);
    expect(new Set(keys).size).toBe(keys.length);
    recordReminders(state, result, now);
    expect(engine(now).notifications.filter((n) => n.link?.id === task.id)).toHaveLength(0);
  });

  it("includes the related employee once in shared reminders and only the owner in private reminders", () => {
    const now = new Date();
    const input = {
      title: "Check the handover",
      priority: "medium" as const,
      scheduledAt: now.toISOString(),
      relatedUserId: "designer",
      reminders: { offsets: [0 as const], customAt: [] },
    };
    const shared = state.createFollowUp({ ...input, visibility: "shared" });
    const privateId = state.createFollowUp({ ...input, visibility: "private" });
    const due = engine(now).notifications.filter((n) => n.userId === "designer");
    expect(due.filter((n) => n.link?.id === shared)).toHaveLength(1);
    expect(due.filter((n) => n.link?.id === privateId)).toHaveLength(0);
    as("designer");
    state.addFollowUpUpdate(shared, "Done");
    expect(notifFor("admin").filter((n) => n.link?.id === shared)).toHaveLength(1);
  });
});

describe("Repeated clicks and resends", () => {
  const input = {
    title: "Laptop fan is loud",
    description: "It started after the last update.",
    category: "Technical Issue" as const,
    priority: "medium" as const,
    attachments: [],
  };

  it("a resent query, reply and resolve create one record and one alert each", () => {
    as("editor");
    const first = st().submitQuery(input);
    const second = st().submitQuery({ ...input, title: "  Laptop fan is loud " });
    expect(second).toEqual(first);
    expect(st().queries.filter((q) => q.title === input.title)).toHaveLength(1);
    expect(notifFor("admin").filter((n) => n.type === "query_new" && n.link?.id === first.id)).toHaveLength(1);

    as("admin");
    for (let i = 0; i < 4; i++) st().replyToQuery(first.id, "I will check today");
    const q = () => st().queries.find((x) => x.id === first.id)!;
    expect(q().messages).toHaveLength(1);
    expect(notifFor("editor").filter((n) => n.link?.id === first.id)).toHaveLength(1);
    // A different message is still delivered.
    st().replyToQuery(first.id, "Please restart once");
    expect(q().messages).toHaveLength(2);
    expect(notifFor("editor").filter((n) => n.link?.id === first.id)).toHaveLength(2);

    st().resolveQuery(first.id);
    st().resolveQuery(first.id);
    expect(notifFor("editor").filter((n) => n.title.startsWith("Your query was resolved"))).toHaveLength(1);
    expect(q().history.filter((h) => h.action === "Marked as resolved")).toHaveLength(1);

    as("editor");
    st().confirmQueryResolution(first.id);
    st().confirmQueryResolution(first.id);
    expect(q().history.filter((h) => h.action === "Confirmed resolution")).toHaveLength(1);
    st().reopenQuery(first.id, "Still loud");
    st().reopenQuery(first.id, "Still loud");
    expect(q().messages.filter((m) => m.kind === "system")).toHaveLength(1);
  });

  it("the admin can reopen a resolved query and the employee is alerted once", () => {
    as("editor");
    const { id } = st().submitQuery(input);
    as("admin");
    st().resolveQuery(id);
    st().reopenQuery(id, "Reopened by admin");
    expect(st().queries.find((q) => q.id === id)!.status).toBe("reopened");
    expect(notifFor("editor").filter((n) => n.title === "Your query was reopened")).toHaveLength(1);
  });

  it("a private note is saved once and never alerts the employee", () => {
    as("admin");
    st().addAdminNote({ queryId: "q_guidelines", body: "Check with HR" });
    st().addAdminNote({ queryId: "q_guidelines", body: "Check with HR " });
    expect(st().adminNotes.filter((n) => n.body === "Check with HR")).toHaveLength(1);
  });

  it("a resent task or comment does not duplicate it", () => {
    const due = new Date(Date.now() + 3 * 3600_000).toISOString();
    const task = { title: "Edit reel", assigneeIds: ["designer"], dueAt: due, priority: "high" as const };
    const id = st().createTask(task);
    expect(st().createTask({ ...task })).toBe(id);
    expect(st().tasks.filter((t) => t.title === "Edit reel")).toHaveLength(1);
    expect(notifFor("designer").filter((n) => n.type === "task_assigned" && n.link?.id === id)).toHaveLength(1);
    // Another assignee is a different task.
    expect(st().createTask({ ...task, assigneeIds: ["developer"] })).not.toBe(id);

    st().addComment(id, "Use the new logo");
    st().addComment(id, "Use the new logo");
    expect(st().tasks.find((t) => t.id === id)!.comments).toHaveLength(1);
    expect(notifFor("designer").filter((n) => n.type === "comment")).toHaveLength(1);
  });

  it("a repeated manual time entry is logged once", () => {
    const due = new Date(Date.now() + 3 * 3600_000).toISOString();
    const id = st().createTask({ title: "Banner", assigneeIds: ["designer"], dueAt: due, priority: "low" });
    as("designer");
    const mine = () => st().timeEntries.filter((e) => e.taskId === id);
    st().addManualTime(id, 45, "Banner layout");
    st().addManualTime(id, 45, "Banner layout");
    expect(mine()).toHaveLength(1);
    // A different amount is separate work.
    st().addManualTime(id, 30);
    expect(mine().map((e) => e.manualMinutes)).toEqual([45, 30]);
  });
});
