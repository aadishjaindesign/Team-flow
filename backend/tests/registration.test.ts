import { afterEach, describe, expect, it, vi } from "vitest";
import { generateVAPIDKeys } from "web-push";
import { DEFAULT_DEPARTMENT, DEFAULT_WORKSPACE } from "@shared/config/organization";
import { execute } from "../src/commands";
import { actorId, issueSession, token } from "../src/auth";
import type { Store } from "../src/database/transaction";
import { notifyRegistrations, vapid } from "../src/notifications";
import { project } from "../src/view";
import { workflowData } from "./fixtures";

afterEach(() => vi.unstubAllEnvs());

const applicant = {
  name: "Applicant",
  email: "applicant@example.test",
  title: "",
  departmentId: DEFAULT_DEPARTMENT,
  role: "employee",
  avatarColor: "blue",
  workspaceIds: [DEFAULT_WORKSPACE],
  managedDepartmentIds: [],
};

function requestData() {
  const state = workflowData();
  state.registrationRequests.push({
    id: "pending",
    name: applicant.name,
    email: applicant.email,
    createdAt: new Date().toISOString(),
  });
  return state;
}

describe("Registration approval", () => {
  const approval = {
    name: "addUser",
    args: [applicant, "pending"],
    actor: "admin",
    id: "approve",
    workspace: "all",
    revision: 1,
  } as const;
  it("backfills a single private bell alert and keeps older requests on the activation-link path", async () => {
    const state = requestData();
    notifyRegistrations(state);
    notifyRegistrations(state);
    expect(project(state, "admin").notifications).toMatchObject([{ read: false, link: { kind: "page", id: "/team" } }]);
    expect(project(state, "designer").notifications).toEqual([]);
    const next = await execute({} as Store, state, { ...approval, args: [...approval.args] });
    expect(next.users.find((u) => u.email === applicant.email)?.pendingActivation).toBe(true);
    expect(next.registrationRequests).toEqual([]);
    expect(next.notifications[0].read).toBe(true);
  });

  it("requires a current matching request and a super admin before transferring any password", async () => {
    const state = requestData();
    state.registrationRequests[0].hasPassword = true;
    for (const patch of [
      { actor: "designer" },
      { args: [applicant, "stale"] },
      { args: [{ ...applicant, email: "other@example.test" }, "pending"] },
    ]) {
      await expect(
        execute({} as Store, state, { ...approval, args: [...approval.args], ...patch }),
      ).rejects.toMatchObject({ status: 403 });
    }
  });
});

describe("Signed sessions and push credentials", () => {
  it("rejects expired or incorrectly signed JWTs before checking session storage", async () => {
    const actor = vi.fn(async () => "admin");
    const store = { actor } as unknown as Store;
    const request = (jwt: string) =>
      new Request("https://example.test/api/admin/sync", { headers: { cookie: "teamflow_admin_session=" + jwt } });
    vi.stubEnv("JWT_SECRET", token());
    const expired = await issueSession("admin", new Date(Date.now() - 1000), "admin");
    await expect(actorId(store, request(expired))).rejects.toMatchObject({ status: 401 });
    const signed = await issueSession("admin", new Date(Date.now() + 60000), "admin");
    const employeeToken = await issueSession("employee", new Date(Date.now() + 60000), "employee");
    await expect(actorId(store, request(employeeToken))).rejects.toMatchObject({ status: 401 });
    vi.stubEnv("JWT_SECRET", token());
    await expect(actorId(store, request(signed))).rejects.toMatchObject({ status: 401 });
    expect(actor).not.toHaveBeenCalled();
  });

  it("accepts a plain VAPID contact email and detects mismatched signing keys", () => {
    const keys = generateVAPIDKeys();
    vi.stubEnv("VAPID_PUBLIC_KEY", keys.publicKey);
    vi.stubEnv("VAPID_PRIVATE_KEY", keys.privateKey);
    vi.stubEnv("VAPID_CONTACT", "push@example.test");
    expect(vapid()?.subject).toBe("mailto:push@example.test");
    vi.stubEnv("VAPID_PRIVATE_KEY", generateVAPIDKeys().privateKey);
    expect(vapid()).toBeUndefined();
  });
});
