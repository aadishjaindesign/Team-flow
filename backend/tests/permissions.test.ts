import { describe, expect, it } from "vitest";
import { canAccessPage, canReviewTask, hasPermission } from "@shared/permissions";
import { project, syncView } from "../src/view";
import { mergeView } from "@shared/protocol";
import { workflowData } from "./fixtures";
import { envelope, validate } from "../src/schema";

describe("Server views", () => {
  it("only exposes registration requests to the Super Admin, including in live changes", () => {
    const data = workflowData();
    const prior = structuredClone(data);
    data.registrationRequests.push({
      id: "registration",
      name: "Applicant",
      email: "applicant@example.test",
      createdAt: new Date().toISOString(),
    });
    expect(project(data, "admin").registrationRequests).toEqual(data.registrationRequests);
    expect(syncView(data, 2, "admin", prior).changes?.some((c) => c.key === "registrationRequests")).toBe(true);
    for (const actor of ["manager", "designer"]) {
      expect(project(data, actor).registrationRequests).toEqual([]);
      expect(syncView(data, 2, actor, prior).changes?.some((c) => c.key === "registrationRequests")).toBe(false);
    }
  });
  it("keeps activation status private to the Super Admin", () => {
    const data = workflowData();
    const employee = data.users.find((u) => u.role === "employee")!;
    employee.pendingActivation = true;
    const profile = (actor: string) => project(data, actor).users.find((u) => u.id === employee.id);
    expect(profile("admin")?.pendingActivation).toBe(true);
    expect(profile("manager")).not.toHaveProperty("pendingActivation");
    expect(profile("colleague")).not.toHaveProperty("pendingActivation");
  });
  it("returns an empty delta for an unchanged revision and still checks the actor", () => {
    const data = workflowData();
    expect(syncView(data, 4, "admin", data)).toEqual({ revision: 4, changes: [], data: {} });
    expect(() => syncView(data, 4, "unknown", data)).toThrow("Session ended.");
  });

  it("sends only the selected employee's administrative permissions", () => {
    const data = workflowData();
    const me = data.users.find((u) => u.id === "developer")!;
    me.access = ["directory", "projects", "reports"];
    expect(canAccessPage(me, "team")).toBe(true);
    expect(canAccessPage(me, "tasks")).toBe(false);
    expect(canAccessPage(me, "reports")).toBe(true);
    expect(canAccessPage(me, "approvals")).toBe(false);
    expect(hasPermission(me, "team.manage")).toBe(false);
    expect(hasPermission(me, "settings.organization")).toBe(false);
    expect(project(data, me.id).adminNotes).toEqual([]);
    expect(
      project(data, me.id).queries.every(
        (q) => q.employeeId === me.id || q.accessGrants.some((g) => g.grantedTo === me.id),
      ),
    ).toBe(true);
    expect(project(data, me.id).notes.every((n) => n.userId === me.id)).toBe(true);
  });

  it("never exposes query links or unshared data to the resolution assignee", () => {
    const data = workflowData();
    const task = data.tasks.find((t) => !!t.resolutionForQueryId)!;
    const assignee = task.assigneeIds[0];
    const view = project(data, assignee);
    expect(view.tasks.some((t) => t.id === task.id)).toBe(true);
    expect(JSON.stringify(view)).not.toContain(task.resolutionForQueryId);
    expect(view.queries.every((q) => q.history.length === 0 && q.resolutionTaskIds.length === 0)).toBe(true);
  });

  it("removes records and page access on the next sync when a grant is revoked", () => {
    const data = workflowData();
    const task = data.tasks.find((t) => !t.resolutionForQueryId)!;
    const employee = data.users.find((u) => u.role === "employee" && !tiedToTask(u.id))!;
    function tiedToTask(id: string) {
      return [task.createdBy, task.ownerId, ...task.assigneeIds].includes(id);
    }
    employee.workspaceIds = [task.workspaceId];
    employee.access = ["tasks"];
    const previous = structuredClone(data);
    const initial = project(previous, employee.id);
    expect(initial.tasks.some((t) => t.id === task.id)).toBe(true);
    expect(initial.tasks.every((t) => t.workspaceId === task.workspaceId)).toBe(true);
    employee.access = [];
    const delta = syncView(data, 12, employee.id, previous);
    const updated = mergeView(initial, JSON.parse(JSON.stringify(delta)));
    expect(updated.tasks.some((t) => t.id === task.id)).toBe(false);
    expect(updated.tasks).toEqual(project(data, employee.id).tasks);
    expect(
      canAccessPage(
        updated.users.find((u) => u.id === employee.id)!,
        "tasks",
      ),
    ).toBe(false);
  });

  it("limits reviewers to submissions and prevents self approval", () => {
    const data = workflowData();
    const me = data.users.find((u) => u.role === "employee")!;
    const task = data.tasks.find((t) => t.status === "submitted")!;
    me.access = ["approvals"];
    me.workspaceIds = [task.workspaceId];
    task.reviewerId = undefined;
    task.assigneeIds = ["someone-else"];
    expect(canReviewTask(me, task)).toBe(true);
    expect(project(data, me.id).tasks.some((t) => t.id === task.id)).toBe(true);
    task.assigneeIds = [me.id];
    expect(canReviewTask(me, task)).toBe(false);
  });
});

describe("Command validation", () => {
  it("rejects demo switches, arbitrary fields and unknown permissions", () => {
    const op = { id: "req", actor: "u", workspace: "all", revision: 1, args: [] };
    expect(envelope.safeParse({ ...op, name: "setCurrentUser" }).success).toBe(false);
    expect(() =>
      validate(envelope.parse({ ...op, name: "updateTask", args: ["task", { status: "completed" }] })),
    ).toThrow();
    expect(() =>
      validate(envelope.parse({ ...op, name: "updateUser", args: ["u", { access: ["team.manage"] }] })),
    ).toThrow();
  });
});

describe("Mobile push", () => {
  it("only accepts HTTPS endpoints at supported push services", async () => {
    const { supportedEndpoint } = await import("../src/notifications");
    expect(supportedEndpoint("https://fcm.googleapis.com/fcm/send/example")).toBe(true);
    expect(supportedEndpoint("https://jmt17.google.com/fcm/send/example")).toBe(true);
    expect(supportedEndpoint("https://jmt17.google.com/other")).toBe(false);
    expect(supportedEndpoint("https://updates.push.services.mozilla.com/wpush/v2/example")).toBe(true);
    expect(supportedEndpoint("https://example.org/test")).toBe(false);
    expect(supportedEndpoint("http://fcm.googleapis.com/")).toBe(false);
  });
});
