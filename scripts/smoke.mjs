// Production integration test. Always target a fresh, isolated database.
import { MongoClient } from "mongodb";
import { startReplica } from "./mongo-local.mjs";
import { chromium } from "playwright";
import { jwtVerify } from "jose";
import { generateVAPIDKeys } from "web-push";
import assert from "node:assert/strict";
import { mkdtempSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";

const dir = mkdtempSync(join(tmpdir(), "tf-test-"));
const port = 3137;
const url = "http://127.0.0.1:" + port;
const apiPort = 4137;
const vapid = generateVAPIDKeys();
const env = {
  ...process.env,
  NODE_ENV: "production",
  JWT_SECRET: randomUUID(),
  MONGO_URL: "",
  TEAMFLOW_SETUP_KEY: process.argv.includes("--local-setup") ? "" : randomUUID(),
  API_HOST: "127.0.0.1",
  API_PORT: String(apiPort),
  APP_ORIGIN: url,
  API_ORIGIN: "http://127.0.0.1:" + apiPort,
  VAPID_PUBLIC_KEY: vapid.publicKey,
  VAPID_PRIVATE_KEY: vapid.privateKey,
  VAPID_CONTACT: "push@example.test",
};
const password = randomUUID();
const ownerEmail = "owner@example.test";
const email = "isha@example.test";
const title = "Prepare the launch calendar";
const headers = { "X-TeamFlow": "1" };
const button = (page, name) => page.getByRole("button", { name, exact: true });
const dialog = (p) => p.getByRole("dialog").last();
const syncUrl = (p) => url + (p === member ? "/api/sync" : "/api/admin/sync");
const state = async (p) => (await (await p.request.get(syncUrl(p))).json()).data;
let replica;
let browser;
let pushContext;
let server;
let backend;
function startApi() {
  // The development loader and production bundle must allocate identical record IDs.
  return process.argv.includes("--dev-api")
    ? spawn(process.execPath, ["--import", "tsx", "src/server.ts"], { cwd: "backend", env, stdio: "inherit" })
    : spawn(process.execPath, ["backend/dist/server.js"], { env, stdio: "inherit" });
}
let owner, member;
const errors = [];
const times = [];
async function page(width, height, profile) {
  const context = profile ?? (await browser.newContext({ viewport: { width, height } }));
  const p = await context.newPage();
  await p.setViewportSize({ width, height });
  p.setDefaultTimeout(6500);
  p.on("pageerror", (error) => {
    console.log("page error", error.message);
    errors.push(error.message);
  });
  p.on("response", async (r) => {
    if (r.url().endsWith("/sync") && r.request().method() === "POST") {
      if (!r.ok()) console.log("command rejected", r.status(), r.request().postDataJSON().name, await r.text());
      await r.finished();
      times.push(Math.round(r.request().timing().responseEnd));
    }
  });
  return p;
}
async function waitForPush(body, portal = "admin") {
  await owner.waitForFunction(
    async ([expected, target]) => {
      const alerts = await (await navigator.serviceWorker.ready).getNotifications();
      return alerts.some((n) => n.body === expected && n.data?.portal === target);
    },
    [body, portal],
    { timeout: 20000 },
  );
}
async function fit(p) {
  const width = await p.evaluate(() => [
    document.documentElement.scrollWidth,
    window.innerWidth,
    document.querySelector("main")?.scrollWidth,
    document.querySelector("main")?.clientWidth,
  ]);
  assert(width[0] <= width[1] && width[2] <= width[3] + 1, "Page overflow " + width);
}
async function command(p, name, args, status = 200) {
  const snapshot = await state(p);
  const response = await p.request.post(syncUrl(p), {
    headers,
    data: {
      id: randomUUID(),
      actor: snapshot.currentUserId,
      workspace: "ws_jains",
      revision: 0,
      name,
      args,
    },
  });
  assert.equal(response.status(), status, name + ": " + response.status());
}
async function login(p, address) {
  await p.getByLabel("Work email").fill(address);
  await p.getByLabel("Password", { exact: true }).fill(password);
  await p.locator("button[type=submit]").click();
  await p.locator('header:visible [aria-label="Live"]').waitFor();
}
async function waitForServer(child, endpoint) {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (child.exitCode !== null) throw Error("Could not start " + endpoint);
    const ready = await fetch(endpoint)
      .then((r) => r.ok)
      .catch(() => false);
    if (ready && child.exitCode === null) return;
    await delay(200);
  }
  throw Error("Timed out waiting for " + endpoint);
}
try {
  replica = await startReplica(join(dir, "mongo"), 27137, "tf_test");
  env.MONGO_URL = replica.url;
  backend = startApi();
  await waitForServer(backend, env.API_ORIGIN + "/api/health");
  server = spawn(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "frontend", "-H", "127.0.0.1", "-p", String(port)],
    {
      env,
      stdio: "inherit",
    },
  );
  await waitForServer(server, url + "/api/health");
  assert.deepEqual(await (await fetch(url + "/api/health")).json(), {
    ok: true,
    database: "mongodb",
  });
  const setup = await (await fetch(url + "/api/sync")).json();
  assert.equal(setup.setup, true, "Expected the isolated empty test database");
  assert.equal(setup.keyRequired, !!env.TEAMFLOW_SETUP_KEY);
  const setupInput = { action: "setup", name: "Owner", email: ownerEmail, password };
  const setupRequest = (data) =>
    fetch(url + (data.action === "setup" ? "/api/admin/session" : "/api/session"), {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
  const registration = { action: "requestRegistration", name: "Isha Mehta", email, password };
  assert.equal((await setupRequest({ ...registration, password: undefined })).status, 400);
  assert.equal((await setupRequest(registration)).status, 409);
  if (env.TEAMFLOW_SETUP_KEY) {
    assert.equal((await setupRequest(setupInput)).status, 403);
    setupInput.key = env.TEAMFLOW_SETUP_KEY;
  }
  assert.equal((await setupRequest({ ...setupInput, sample: true })).status, 400);
  const shell = process.env.CHROMIUM_PATH;
  browser = await chromium.launch(shell && existsSync(shell) ? { executablePath: shell } : {});
  if (process.argv.includes("--web-push")) {
    // Subscription needs a regular browser profile. Use a temporary one for this test alone.
    pushContext = await chromium.launchPersistentContext("", {
      executablePath: shell,
      viewport: { width: 1366, height: 830 },
    });
    await pushContext.grantPermissions(["notifications"], { origin: url });
  }
  owner = await page(1366, 830, pushContext);
  member = await page(390, 844, owner.context());
  await member.goto(url + "/employee");
  await member.getByText("Workspace setup pending").waitFor();
  assert.equal(await member.getByRole("link", { name: "Set up Super Admin" }).getAttribute("href"), "/admin/login");
  await owner.goto(url + "/admin");
  await owner.locator("#name").fill("Anil Sharma");
  await owner.locator("#organization").fill("Browser Test");
  if (env.TEAMFLOW_SETUP_KEY) await owner.locator("#setupKey").fill(env.TEAMFLOW_SETUP_KEY);
  assert.equal(await owner.locator('input[name="sample"]').count(), 0);
  await login(owner, ownerEmail);
  assert.equal(owner.url(), url + "/admin/dashboard");
  const fresh = await state(owner);
  const getCookie = async (p) =>
    (await p.context().cookies(url)).find(
      (c) => c.name === (p === owner ? "teamflow_admin_session" : "teamflow_employee_session"),
    );
  const session = await getCookie(owner);
  assert(session.httpOnly);
  const verifySession = async (jwt) =>
    (
      await jwtVerify(jwt, new TextEncoder().encode(env.JWT_SECRET), {
        issuer: "teamflow",
        audience: "teamflow-api",
        algorithms: ["HS256"],
      })
    ).payload;
  const claims = await verifySession(session.value);
  assert.equal(claims.sub, fresh.currentUserId);
  assert(claims.exp > claims.iat);
  const withCookie = (value, portal = "employee") =>
    fetch(url + (portal === "admin" ? "/api/admin/sync" : "/api/sync"), {
      headers: { cookie: "teamflow_" + portal + "_session=" + value },
    });
  assert.equal(claims.portal, "admin");
  assert.equal((await withCookie(session.value)).status, 401);
  assert.equal((await withCookie(session.value + "x", "admin")).status, 401);
  assert.deepEqual(
    fresh.users.map((u) => u.role),
    ["super_admin"],
  );
  assert.equal(fresh.orgSettings.organization.name, "Browser Test");
  for (const collection of [
    "registrationRequests",
    "tasks",
    "projects",
    "followUps",
    "notifications",
    "notes",
    "queries",
    "reminders",
    "timeEntries",
    "adminNotes",
  ]) {
    assert.deepEqual(fresh[collection], [], collection);
  }
  assert.equal((await setupRequest(setupInput)).status, 409);
  await fit(owner);
  await owner.screenshot({ path: join(dir, "dashboard.png") });
  const pushEnabled = async (p, path) => {
    for (let i = 0; i < 100; i++) {
      if ((await (await p.request.get(url + path)).json()).enabled) return true;
      await delay(250);
    }
    return false;
  };
  const device = await (await owner.request.get(url + "/api/admin/push")).json();
  assert.equal(device.key, vapid.publicKey);
  if (!pushContext) {
    assert.equal(device.enabled, false);
    assert.equal(
      (await owner.request.post(url + "/api/admin/push", { headers, data: { action: "test" } })).status(),
      403,
    );
  }
  const pushToggle = owner.getByRole("switch", { name: "Web Push on this device" });
  if (pushContext) {
    // Notification permission is already granted, so this account connects without a click.
    assert(await pushEnabled(owner, "/api/admin/push"), "Push should connect when permission is already granted");
    await owner.goto(url + "/admin/settings?section=notifications");
    await owner
      .locator('[role=switch][aria-label="Web Push on this device"][aria-checked=true]')
      .waitFor({ timeout: 50000 });
    await button(owner, "Test push").click({ timeout: 50000 });
    await waitForPush("Test notification from TeamFlow.");
    await owner.goto(url + "/admin/dashboard");
    console.log("Received VAPID test via the device settings button");
  }
  // The shared registration URL must also work in a tab with the admin cookie.
  const registrationTab = await owner.context().newPage();
  registrationTab.setDefaultTimeout(6500);
  await registrationTab.goto(url + "/employee/register");
  await button(registrationTab, "Request access").waitFor();
  assert.equal(registrationTab.url(), url + "/employee/register");
  await registrationTab.reload();
  await registrationTab.getByLabel("Full name").waitFor();
  assert.equal(registrationTab.url(), url + "/employee/register");
  assert.equal((await state(registrationTab)).currentUserId, fresh.currentUserId);
  await member.goto(url);
  await member.getByRole("heading", { name: "Employee sign in" }).waitFor();
  assert.equal(member.url(), url + "/employee/login");
  assert.equal((await setupRequest({ action: "login", email: ownerEmail, password })).status, 403);
  await member.getByRole("link", { name: "New employee? Register here" }).click();
  await member.getByRole("heading", { name: "Employee registration" }).waitFor();
  assert.equal(member.url(), url + "/employee/register");
  await member.getByLabel("Full name").fill(registration.name);
  await member.getByLabel("Work email").fill(email);
  await member.getByLabel("Password", { exact: true }).fill(password);
  await member.getByLabel("Confirm password").fill(randomUUID());
  await button(member, "Request access").click();
  await member.getByText("Passwords do not match.").waitFor();
  await member.getByLabel("Confirm password").fill(password);
  await member.screenshot({ path: join(dir, "registration.png") });
  await button(member, "Request access").click();
  await member.getByText("Request submitted").waitFor();
  assert.equal(await member.getByText(/Already registered/i).count(), 0);
  assert.equal((await setupRequest({ action: "login", email, password })).status, 403);
  assert.equal((await setupRequest({ action: "login", email, password: randomUUID() })).status, 401);
  assert.equal((await member.request.get(url + "/api/sync")).status(), 401);
  await registrationTab.getByLabel("Full name").fill(registration.name);
  await registrationTab.getByLabel("Work email").fill(email.toUpperCase());
  const duplicate = randomUUID();
  await registrationTab.getByLabel("Password", { exact: true }).fill(duplicate);
  await registrationTab.getByLabel("Confirm password").fill(duplicate);
  await button(registrationTab, "Request access").click();
  await registrationTab.getByText("Request submitted").waitFor();
  assert.equal((await state(registrationTab)).currentUserId, fresh.currentUserId);
  await registrationTab.close();
  console.log("Admin stays signed in after opening, reloading and submitting the registration form");
  assert.equal((await setupRequest({ ...registration, email: ownerEmail })).status, 202);
  const pending = await state(owner);
  assert.equal(pending.users.length, 1);
  assert.equal(pending.registrationRequests.length, 1);
  assert.equal(pending.notifications.length, 1);
  assert.equal(pending.notifications[0].registrationId, pending.registrationRequests[0].id);
  if (pushContext) {
    await waitForPush(registration.name + " requested access. Review in Team Members.");
    assert.equal((await (await owner.request.get(url + "/api/admin/push")).json()).enabled, true);
    await owner.goto(url + "/admin/settings?section=notifications");
    await button(owner, "Test push").waitFor({ timeout: 20000 });
    await pushToggle.click();
    await owner.getByText("Push disabled on this device").waitFor();
    assert.equal((await (await owner.request.get(url + "/api/admin/push")).json()).enabled, false);
    await owner.goto(url + "/admin/dashboard");
    console.log("Received live employee registration push, then disabled this test subscription");
  }
  assert(!JSON.stringify(pending).includes(password));
  await owner.getByRole("link", { name: /1 employee registration request/ }).waitFor();
  await button(owner, "Notifications, 1 unread").click();
  await owner.getByRole("button", { name: /Employee registration request/ }).click();
  await owner.getByText(registration.name, { exact: true }).waitFor();
  await button(owner, "Copy registration URL").waitFor();
  await owner.screenshot({ path: join(dir, "requests.png") });
  const reviewRequest = !process.argv.includes("--direct-invite");
  if (reviewRequest) {
    await button(owner, "Review").click();
    assert.equal(await owner.getByLabel("Full name", { exact: true }).inputValue(), registration.name);
    assert.equal(await owner.getByLabel("Email", { exact: true }).inputValue(), email);
  } else {
    await button(owner, "Add employee").click();
    await owner.getByLabel("Full name", { exact: true }).fill(registration.name);
    await owner.getByLabel("Email", { exact: true }).fill(email);
  }
  await owner.getByRole("checkbox", { name: "Reports" }).click();
  await button(dialog(owner), reviewRequest ? "Approve registration" : "Add employee").click();
  let link;
  if (reviewRequest) {
    await owner.getByText("Registered", { exact: true }).first().waitFor();
    assert.equal((await setupRequest({ action: "login", email, password: duplicate })).status, 401);
    await member.goto(url + "/employee");
  } else {
    link = await owner.getByLabel("Invite link").inputValue();
    assert.equal(new URL(link).pathname, "/employee/register");
    assert.equal(new URL(link).origin, url);
    await button(owner, "Done").click();
    await owner.getByText("Registration pending").waitFor();
    assert.equal((await state(owner)).registrationRequests.length, 0);
    await member.goto(link);
    await button(member, "Activate account").waitFor();
    const wrongEmail = await member.request.post(url + "/api/session", {
      headers,
      data: { action: "activate", email: ownerEmail, password, invite: new URL(link).hash.split("=")[1] },
    });
    assert.equal(wrongEmail.status(), 403);
  }
  await login(member, email);
  assert.equal(member.url(), url + "/employee/dashboard");
  await owner.getByText("Registered", { exact: true }).waitFor();
  const user = (await state(member)).currentUserId;
  const employeeJWT = (await getCookie(member)).value;
  assert.equal((await verifySession(employeeJWT)).sub, user);
  assert.equal((await verifySession(employeeJWT)).portal, "employee");
  assert.equal((await withCookie(employeeJWT, "admin")).status, 401);
  const wrongPortal = await owner.request.post(url + "/api/admin/session", {
    headers,
    data: { action: "login", email, password },
  });
  assert.equal(wrongPortal.status(), 403);
  assert.equal((await state(owner)).currentUserId, fresh.currentUserId);
  assert.equal((await state(member)).currentUserId, user);
  assert.equal((await state(owner)).registrationRequests.length, 0);
  if (link) {
    const replay = await member.request.post(url + "/api/session", {
      headers,
      data: {
        action: "activate",
        email,
        password,
        invite: new URL(link).hash.split("=")[1],
      },
    });
    assert.equal(replay.status(), 403);
  }
  await button(member, "More").click();
  await button(member, "Sign out").click();
  await member.getByLabel("Work email").waitFor();
  assert.equal(member.url(), url + "/employee/login");
  assert.equal((await state(owner)).currentUserId, fresh.currentUserId);
  assert.equal((await withCookie(employeeJWT)).status, 401);
  await login(member, email);
  assert.equal((await state(member)).currentUserId, user);
  await owner.request.post(url + "/api/admin/session", { headers, data: { action: "logout" } });
  await owner.goto(url + "/admin/dashboard");
  await owner.getByRole("heading", { name: "Super Admin sign in" }).waitFor();
  assert.equal(owner.url(), url + "/admin/login");
  assert.equal((await state(member)).currentUserId, user);
  await login(owner, ownerEmail);
  assert.equal(owner.url(), url + "/admin/dashboard");
  await owner.locator('a[href="/admin/team"]').first().click();
  await button(owner, "Copy registration URL").waitFor();
  console.log("Both portals share a browser with independent role checks, login, logout and navigation");
  assert.equal((await setupRequest({ ...registration, email: "second@example.test" })).status, 202);
  const [request] = (await state(owner)).registrationRequests;
  assert.deepEqual((await state(member)).registrationRequests, []);
  assert.equal(
    (await state(member)).notifications.some((n) => n.registrationId),
    false,
  );
  await command(member, "dismissRegistration", [request.id], 403);
  await button(owner, "Decline").click();
  await button(dialog(owner), "Decline").click();
  await owner.getByText("second@example.test", { exact: true }).waitFor({ state: "hidden" });
  await owner.locator("header:visible [aria-label=Live]").waitFor();
  assert.equal((await state(owner)).registrationRequests.length, 0);
  console.log("Employee registration, admin review, duplicate prevention, activation and decline passed");
  const item = {
    id: randomUUID(),
    actor: user,
    workspace: "ws_jains",
    revision: 0,
    name: "createNote",
    args: [{ title: "Save once", body: "One note" }],
  };
  const writes = await Promise.all([0, 1].map(() => member.request.post(url + "/api/sync", { headers, data: item })));
  assert(writes.every((r) => r.ok()));
  assert.equal((await state(member)).notes.filter((n) => n.title === "Save once").length, 1);
  await fit(member);
  await member.screenshot({ path: join(dir, "employee.png") });
  assert.equal((await state(member)).adminNotes.length, 0);
  assert.equal((await state(member)).queries.length, 0);
  assert.equal((await state(member)).tasks.length, 0);
  const forbiddenInvite = await member.request.post(url + "/api/session", {
    headers,
    data: { action: "invite", userId: fresh.currentUserId, email: ownerEmail },
  });
  assert.equal(forbiddenInvite.status(), 403);
  await command(member, "updateUser", [user, { role: "super_admin" }], 403);
  await command(member, "updateOrgSettings", [{ accentColor: "#ffffff" }], 403);
  await command(member, "updateUser", [user, { access: ["tasks"] }], 403);
  await button(member, "More").click();
  await button(member, "Reports").waitFor();
  assert.equal(await button(member, "Team Members").count(), 0);
  await command(owner, "updateUser", [user, { access: [] }]);
  await button(member, "Reports").waitFor({ state: "hidden" });
  await member.keyboard.press("Escape");
  console.log("invite, filtering and live permission revocation passed");
  await button(owner, "Actions for Isha Mehta").click();
  await owner.getByText("Assign task", { exact: true }).click();
  await owner.locator("#task-title").fill(title);
  await button(owner, "Advanced options").click();
  await owner.getByLabel("Approval required").click();
  const start = Date.now();
  // Four submits in the same render must create exactly one task.
  await button(dialog(owner), "Create task").evaluate((b) => {
    for (let i = 0; i < 4; i++) b.form.requestSubmit();
  });
  await member.getByText(title, { exact: true }).first().waitFor();
  console.log("assignment visible on mobile in", Date.now() - start, "ms including click");
  await fit(member);
  await dialog(owner).waitFor({ state: "hidden" });
  const assigned = await state(member);
  assert.equal(assigned.tasks.filter((t) => t.title === title).length, 1);
  assert.equal(assigned.notifications.filter((n) => n.type === "task_assigned").length, 1);
  const task = assigned.tasks.find((t) => t.title === title);
  assert.match(task.id, /^task_op_.+_1$/);
  assert(task?.approvalRequired);
  const assignment = (await state(member)).notifications.find(
    (n) => n.type === "task_assigned" && n.link?.id === task.id,
  );
  assert(assignment && !assignment.read);
  await command(member, "markNotificationRead", [assignment.id]);
  assert((await state(member)).notifications.find((n) => n.id === assignment.id).read);
  await command(member, "setTaskStatus", [task.id, "completed"], 409);
  await command(member, "updateTask", [task.id, { approvalRequired: false }], 403);
  await member.locator("main").getByText(title, { exact: true }).first().click();
  await delay(300);
  await member.screenshot({ path: join(dir, "drawer.png") });
  await button(dialog(member), "Submit work").click();
  await member.getByPlaceholder("What did you complete? Anything the reviewer should know?").fill("Calendar ready");
  await dialog(member)
    .locator("input[type=file]")
    .setInputFiles({ name: "plan.txt", mimeType: "text/plain", buffer: Buffer.from("Launch calendar") });
  await dialog(member).getByText("plan.txt").first().waitFor();
  await owner.locator('a[href="/admin/approvals"]').first().click();
  await button(dialog(member), "Submit for review").click();
  await owner.locator("main").getByText(title, { exact: true }).first().waitFor();
  const submitted = (await state(owner)).tasks.find((t) => t.id === task.id);
  assert.equal(submitted.status, "submitted");
  assert.equal(
    await (await owner.request.get(url + submitted.attachments[0].downloadUrl.replace("/api/", "/api/admin/"))).text(),
    "Launch calendar",
  );
  await command(member, "approveTask", [task.id], 403);
  await command(owner, "approveTask", [task.id, "Approved"]);
  await member.getByText("Your work was approved").first().waitFor();
  await member.reload();
  await member.locator("main").waitFor();
  assert.equal((await state(member)).tasks[0].status, "completed");
  await command(member, "createNote", [{ title: "Private", body: "Personal note" }]);
  assert(!(await state(owner)).notes.some((n) => n.body === "Personal note"));
  if (pushContext) {
    // Same browser, permission already granted: the employee account connects by itself too.
    assert(await pushEnabled(member, "/api/push"), "Employee push should connect without a click");
  }
  await member.goto(url + "/employee/help-desk");
  await button(member, "New private query").click();
  await member.locator("#q-title").fill("Check my leave");
  await member.locator("#q-desc").fill("Private detail");
  const ids = [];
  const intercept = async (route) => {
    const req = route.request();
    if (req.method() !== "POST" || req.postDataJSON().name !== "submitQuery") return route.continue();
    ids.push(req.postDataJSON().id);
    if (ids.length === 1) {
      // Simulate a lost response after the write has already been committed.
      assert((await route.fetch()).ok());
      return route.abort("failed");
    }
    if (ids.length === 2) return route.abort("failed");
    await route.continue();
  };
  await member.route("**/api/sync", intercept);
  await button(dialog(member), "Send privately").evaluate((b) => {
    for (let i = 0; i < 4; i++) b.form.requestSubmit();
  });
  await member.getByText("Change could not be saved", { exact: true }).waitFor();
  assert.equal(await member.locator("#q-desc").inputValue(), "Private detail");
  await button(dialog(member), "Send privately").click();
  await member.getByText("Query sent privately").waitFor();
  await member.unroute("**/api/sync", intercept);
  assert.equal(ids.length, 3);
  assert.equal(new Set(ids).size, 1);
  const inbox = await state(owner);
  assert.equal(inbox.queries.length, 1);
  assert.equal(inbox.notifications.filter((n) => n.type === "query_new").length, 1);
  const query = inbox.queries[0];
  assert.equal(query.id, "q_" + ids[0] + "_1");
  await button(member, "View my query").click();
  await member.waitForURL(url + "/employee/help-desk?q=" + query.id);
  await owner
    .getByRole("button", { name: /^Notifications, / })
    .first()
    .click();
  await owner.getByRole("button", { name: /New private query from Isha/ }).click();
  await owner.waitForURL(url + "/admin/help-desk?q=" + query.id);
  const reply = (page) => page.getByRole("textbox", { name: "Reply", exact: true });
  await reply(owner).fill("I will check.");
  await owner.getByRole("tab", { name: "Private admin note" }).click();
  await owner.getByRole("textbox", { name: "Private admin note" }).fill("Owner only");
  await button(owner, "Save private note").click();
  await reply(owner).waitFor();
  assert.equal(await reply(owner).inputValue(), "I will check.");
  assert.equal((await state(member)).notifications.filter((n) => n.type === "query_reply").length, 0);
  if (pushContext) await member.goto("about:blank");
  await button(owner, "Send to Isha Mehta").evaluate((b) => {
    for (let i = 0; i < 4; i++) b.click();
  });
  await owner.getByText("Reply sent to Isha Mehta", { exact: true }).waitFor();
  if (pushContext) {
    await waitForPush(query.code + " · I will check.", "employee");
    console.log("Employee web push received with employee portal closed");
  }
  const visible = await state(member);
  assert.equal(visible.queries[0].messages.length, 1);
  assert.equal(visible.queries[0].messages[0].body, "I will check.");
  assert(!JSON.stringify(visible).includes("Owner only"));
  const replies = visible.notifications.filter((n) => n.type === "query_reply");
  assert.equal(replies.length, 1);
  if (!pushContext) await member.locator("main").getByText("I will check.", { exact: true }).waitFor();
  await member.goto(url + "/employee/notifications?open=" + replies[0].id);
  await member.waitForURL(url + "/employee/help-desk?q=" + query.id);
  await member.locator("main").getByText("I will check.", { exact: true }).waitFor();
  await reply(member).fill("Thanks for the update");
  await button(member, "Send").click();
  await owner.locator("main").getByText("Thanks for the update", { exact: true }).waitFor();
  assert.equal((await state(owner)).notifications.filter((n) => n.type === "query_reply").length, 1);
  await fit(member);
  await member.screenshot({ path: join(dir, "messages.png") });
  console.log("Repeated submits, lost response, private note, both live replies and alert links passed");
  if (pushContext) {
    // An explicit opt-in should survive reauthentication on this device.
    await member.request.post(url + "/api/session", { headers, data: { action: "logout" } });
    await member.goto(url + "/employee/login");
    await login(member, email);
    for (let i = 0; i < 20; i++) {
      if ((await (await member.request.get(url + "/api/push")).json()).enabled) break;
      await delay(250);
    }
    assert.equal((await (await member.request.get(url + "/api/push")).json()).enabled, true);
    await Promise.all([owner.goto("about:blank"), member.goto("about:blank")]);
    assert(!pushContext.pages().some((p) => p.url().startsWith(url)));
    await command(owner, "addComment", [task.id, "Closed app comment"]);
    const comment = (await state(member)).notifications.find((n) => n.type === "comment");
    assert(comment);
    let delivered = false;
    for (let i = 0; i < 100 && !delivered; i++) {
      const worker = pushContext.serviceWorkers().find((w) => w.url() === url + "/sw.js");
      delivered = await worker?.evaluate(async (id) => {
        const events = await self.registration.getNotifications();
        return events.some(
          (n) =>
            n.data?.portal === "employee" &&
            n.data?.notificationId === id &&
            n.title === "Anil commented" &&
            n.body.endsWith(": Closed app comment"),
        );
      }, comment.id);
      if (!delivered) await delay(200);
    }
    assert(delivered, "Web Push should arrive without an open TeamFlow page");
    console.log("Employee push restored after login and task comment received with all app pages closed");
    await owner.goto(url + "/admin/dashboard");
    await member.goto(url + "/employee/notifications?open=" + comment.id);
    await dialog(member).getByText("Closed app comment", { exact: true }).waitFor();
  }
  await member.goto(url + "/employee/dashboard");
  await member.locator("main").waitFor();
  await command(owner, "updateUser", [
    user,
    { access: ["tasks", "approvals", "directory", "reports", "projects", "followups"] },
  ]);
  await command(owner, "createTask", [
    {
      title: "Internal agenda",
      assigneeIds: [visible.users.find((u) => u.role === "super_admin").id],
      priority: "medium",
      dueAt: new Date(Date.now() + 1000000).toISOString(),
    },
  ]);
  assert((await state(member)).tasks.some((t) => t.title === "Internal agenda"));
  await command(owner, "updateUser", [user, { access: [] }]);
  assert(!(await state(member)).tasks.some((t) => t.title === "Internal agenda"));
  await command(member, "addComment", [task.id, "First update"]);
  await command(member, "createReminder", [{ title: "Check progress", at: new Date(Date.now() + 500).toISOString() }]);
  await member.getByText("Check progress", { exact: true }).first().waitFor({ timeout: 15000 });
  assert.equal(
    (await state(member)).notifications.filter((n) => n.type === "reminder" && n.body === "Check progress").length,
    1,
  );
  console.log("in-app notification, read status and scheduled reminder passed");
  await command(member, "createFollowUp", [
    { title: "Continue tomorrow", priority: "medium", scheduledAt: new Date(Date.now() + 86400000).toISOString() },
  ]);
  await command(
    member,
    "createProject",
    [
      {
        name: "Project",
        description: "",
        workspaceId: "ws_jains",
        managerId: user,
        memberIds: [],
        startDate: new Date().toISOString(),
        deadline: new Date(Date.now() + 1000000).toISOString(),
        priority: "medium",
        status: "active",
        color: "blue",
      },
    ],
    403,
  );
  await command(member, "updateUserSettings", [{ theme: "dark" }]);
  await command(owner, "updateTask", [task.id, { title: "Revised title" }]);
  assert((await state(member)).tasks.some((t) => t.title === "Revised title"));
  await command(member, "setReportedActivity", ["Working on launch copy"]);
  await command(owner, "setUserStatus", [user, "inactive"]);
  await member.getByLabel("Work email").waitFor();
  assert.equal((await member.request.get(url + "/api/sync")).status(), 401);
  console.log("assignment, upload, approval, privacy, session revocation passed");
  console.log("browser POST latency in ms", times);
  const manifest = await (await owner.request.get(url + "/manifest.webmanifest")).json();
  assert.equal(manifest.display, "standalone");
  assert(await owner.evaluate(async () => !!(await navigator.serviceWorker.ready).active));
  await owner.setViewportSize({ width: 360, height: 800 });
  for (const route of [
    "dashboard",
    "team",
    "projects",
    "my-tasks",
    "tasks",
    "calendar",
    "reports",
    "follow-ups",
    "help-desk",
    "approvals",
    "notes",
    "notifications",
    "settings",
  ]) {
    await owner.goto(url + "/admin/" + route);
    await owner.locator("main").waitFor();
    await owner.evaluate(() => document.fonts.ready);
    await delay(160);
    await fit(owner).catch((e) => errors.push(route + " " + e.message));
    if (route === "team") {
      await button(owner, "Add employee").click();
      await owner.getByRole("checkbox", { name: "Reports" }).scrollIntoViewIfNeeded();
      await delay(220);
      await owner.screenshot({ path: join(dir, "access.png") });
    }
  }
  const sections = owner.getByRole("navigation", { name: "Settings sections" }).getByRole("button");
  const count = await sections.count();
  assert(count > 0);
  for (let index = 0; index < count; index++) {
    const section = sections.nth(index);
    const name = (await section.innerText()).trim();
    await section.click();
    await owner.getByRole("heading", { name, exact: true, level: 2 }).waitFor();
    if (name === "Data settings") await owner.getByText("MongoDB", { exact: true }).waitFor();
    await fit(owner).catch((e) => errors.push("Settings " + name + " " + e.message));
  }
  console.log("Settings panels checked", count);
  await owner.context().setOffline(true);
  await owner.reload();
  await owner.getByText("You’re offline").waitFor();
  console.log("PWA and 13 mobile routes checked. Screenshots", dir);
  // No page can open an EventSource after this point. A restarted API must
  // still process scheduled reminders without waiting for a user to sign in.
  await member.goto("about:blank");
  await owner.goto("about:blank");
  await owner.context().setOffline(false);
  const due = Date.now() + 1500;
  await command(owner, "createReminder", [{ title: "After restart", at: new Date(due).toISOString() }]);
  backend.kill("SIGTERM");
  await once(backend, "exit");
  replica.server.kill("SIGTERM");
  await once(replica.server, "exit");
  replica = await startReplica(join(dir, "mongo"), 27137, "tf_test");
  await delay(Math.max(0, due - Date.now() + 50));
  backend = startApi();
  await waitForServer(backend, env.API_ORIGIN + "/api/health");
  for (let attempt = 0; attempt < 30; attempt++) {
    if ((await state(owner)).notifications.some((n) => n.body === "After restart")) break;
    await delay(150);
  }
  assert.equal((await state(owner)).notifications.filter((n) => n.body === "After restart").length, 1);
  console.log("reminder after server restart with no open dashboard passed");
  assert((await state(owner)).tasks.some((item) => item.id === task.id && item.title === "Revised title"));
  const client = new MongoClient(replica.url, { promoteBuffers: true });
  try {
    const mongo = client.db();
    const saved = await mongo.collection("tf_tasks").findOne({ _id: task.id });
    assert.equal(saved.title, "Revised title");
    assert.equal(saved.status, "completed");
    assert.equal(await mongo.collection("tf_users").countDocuments(), 2);
    assert.equal(await mongo.collection("tf_registrationPasswords").countDocuments(), 0);
    const credentials = await mongo.collection("tf_credentials").findOne({ _id: user });
    assert.match(credentials.password, /^[a-f0-9]{64}\.[a-f0-9]{128}$/);
    assert.equal(await mongo.collection("tf_notes").countDocuments({ title: "Save once" }), 1);
    const upload = await mongo.collection("tf_files").findOne({ _id: submitted.attachments[0].id });
    assert.equal(upload.content.toString(), "Launch calendar");
    console.log("MongoDB users, task, note and file verified directly after database and API restart");
  } finally {
    await client.close();
  }
  assert.deepEqual(errors, []);
} catch (e) {
  for (const [p, name] of [
    [owner, "owner"],
    [member, "member"],
  ])
    if (p) {
      await p.screenshot({ path: join(dir, name + "-fail.png") });
      console.log(name, (await p.locator("body").innerText()).slice(-640));
    }
  console.log("test directory", dir);
  throw e;
} finally {
  await pushContext?.close();
  await browser?.close();
  server?.kill("SIGTERM");
  backend?.kill("SIGTERM");
  replica?.server.kill("SIGTERM");
}
