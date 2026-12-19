import { describe, expect, it } from "vitest";
import { dayKey, zonedToISO, timeKey } from "@shared/dates";
import { canStartTimer, checkTransition, isTaskOverdue, nextOccurrence, taskProgress, followUpBucket } from "@shared/domain";
import { inQuietHours } from "@shared/dates";
import type { FollowUp } from "@shared/types";

describe("dates (Asia/Kolkata)", () => {
  it("converts wall-clock IST to UTC and back", () => {
    const iso = zonedToISO("2026-12-12", "14:30");
    expect(iso).toBe("2026-12-12T09:00:00.000Z");
    expect(dayKey(iso)).toBe("2026-12-12");
    expect(timeKey(iso)).toBe("14:30");
  });
});

describe("tasks", () => {
  const now = new Date("2026-12-12T08:00:00Z");
  it("derives overdue only for open tasks", () => {
    expect(isTaskOverdue({ dueAt: "2026-12-12T07:00:00Z", status: "in_progress" }, now)).toBe(true);
    expect(isTaskOverdue({ dueAt: "2026-12-12T07:00:00Z", status: "completed" }, now)).toBe(false);
    expect(isTaskOverdue({ dueAt: "2026-12-12T07:00:00Z", status: "cancelled" }, now)).toBe(false);
    expect(isTaskOverdue({ dueAt: "2026-12-12T09:00:00Z", status: "todo" }, now)).toBe(false);
  });
  it("computes progress from checklist, then manual value, never random", () => {
    const checklist = [
      { id: "a", text: "a", done: true },
      { id: "b", text: "b", done: false },
    ];
    expect(taskProgress({ checklist, status: "in_progress" })).toBe(50);
    expect(taskProgress({ checklist: [], manualProgress: 30, status: "in_progress" })).toBe(30);
    expect(taskProgress({ checklist: [], status: "todo" })).toBe(0);
    expect(taskProgress({ checklist, status: "completed" })).toBe(100);
  });
  it("blocks approval-required tasks from skipping review", () => {
    const t = { status: "in_progress" as const, approvalRequired: true };
    expect(checkTransition(t, "completed", { canReview: false, isAssignee: true }).ok).toBe(false);
    expect(checkTransition(t, "completed", { canReview: true, isAssignee: false }).ok).toBe(false);
    const submitted = { status: "submitted" as const, approvalRequired: true };
    const r = checkTransition(submitted, "completed", { canReview: true, isAssignee: false });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.needs).toBe("approval");
    expect(checkTransition(t, "submitted", { canReview: false, isAssignee: true })).toMatchObject({
      ok: false,
      needs: "submission",
    });
    expect(
      checkTransition({ status: "todo", approvalRequired: false }, "in_progress", {
        canReview: false,
        isAssignee: true,
      }).ok,
    ).toBe(true);
  });

  it("does not time work that is under review or finished", () => {
    expect(canStartTimer({ status: "todo" })).toBe(true);
    expect(canStartTimer({ status: "revision" })).toBe(true);
    expect(canStartTimer({ status: "submitted" })).toBe(false);
    expect(canStartTimer({ status: "completed" })).toBe(false);
    expect(canStartTimer({ status: "cancelled" })).toBe(false);
  });
});

describe("recurrence", () => {
  it("daily keeps the time of day", () => {
    const next = nextOccurrence({ frequency: "daily" }, zonedToISO("2026-12-12", "11:30"))!;
    expect(dayKey(next)).toBe("2026-12-13");
    expect(timeKey(next)).toBe("11:30");
  });
  it("weekdays skips the weekend", () => {
    // 2026-12-11 is a Friday
    expect(dayKey(nextOccurrence({ frequency: "weekdays" }, zonedToISO("2026-12-11", "19:00"))!)).toBe("2026-12-14");
  });
  it("respects end dates", () => {
    expect(nextOccurrence({ frequency: "daily", endDate: "2026-12-12" }, zonedToISO("2026-12-12", "10:00"))).toBeNull();
  });
  it("monthly lands on the same day of month", () => {
    expect(dayKey(nextOccurrence({ frequency: "monthly" }, zonedToISO("2026-12-22", "17:00"))!)).toBe("2027-01-22");
  });
});

describe("follow-up buckets", () => {
  const base = { status: "pending", scheduledAt: zonedToISO("2026-12-12", "16:30") } as FollowUp;
  const now = new Date(zonedToISO("2026-12-12", "13:00"));
  it("classifies by effective (snoozed) time", () => {
    expect(followUpBucket(base, now)).toBe("today");
    expect(followUpBucket({ ...base, scheduledAt: zonedToISO("2026-12-12", "11:00") }, now)).toBe("overdue");
    expect(
      followUpBucket(
        { ...base, scheduledAt: zonedToISO("2026-12-12", "11:00"), snoozedUntil: zonedToISO("2026-12-12", "13:15") },
        now,
      ),
    ).toBe("today");
    expect(followUpBucket({ ...base, scheduledAt: zonedToISO("2026-12-14", "11:00") }, now)).toBe("upcoming");
  });
});

describe("quiet hours", () => {
  it("handles overnight windows", () => {
    expect(inQuietHours("23:00", "21:00", "08:00")).toBe(true);
    expect(inQuietHours("07:59", "21:00", "08:00")).toBe(true);
    expect(inQuietHours("12:00", "21:00", "08:00")).toBe(false);
  });
});
