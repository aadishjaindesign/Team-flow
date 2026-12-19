import { produce } from "immer";
import { INVITE_HOURS } from "@shared/config/limits";
import { nameProblem, passwordProblem } from "@shared/validation";
import { OWNER_DEPARTMENT, WORKSPACE_IDS } from "@shared/config/organization";
import { config } from "../config";
import { z } from "zod";
import { remember } from "../database/workspace";
import { transaction, type Store } from "../database/transaction";
import {
  actorId,
  issueSession,
  requestPortal,
  sessionResponse,
  digest,
  passwordHash,
  sessionHash,
  token,
  verify,
} from "../auth";
import { portalFor, type Portal } from "@shared/portal";
import { allow, ApiError, json, readBody } from "../http";
import { deliver, notifyRegistrations } from "../notifications";
import { emptyData } from "@shared/actions/general";
import type { User } from "@shared/types";

const email = z.string().trim().toLowerCase().email().max(254);
const name = z
  .string()
  .superRefine((value, ctx) => {
    const problem = nameProblem(value);
    if (problem) ctx.addIssue({ code: "custom", message: problem });
  })
  .transform((value) => value.trim().replace(/\s+/g, " "));
const password = z.string().superRefine((value, ctx) => {
  const problem = passwordProblem(value);
  if (problem) ctx.addIssue({ code: "custom", message: problem });
});
const input = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("setup"),
    email,
    password,
    name,
    organization: z.string().trim().min(1).max(120).optional(),
    key: z.string().optional(),
  }),
  z.object({ action: z.literal("login"), email, password: z.string().min(1).max(256) }),
  z.strictObject({ action: z.literal("requestRegistration"), name, email, password }),
  z.object({ action: z.literal("activate"), email, password, invite: z.string().length(64) }),
  z.object({ action: z.literal("invite"), userId: z.string(), email }),
  z.object({ action: z.literal("logout") }),
]);

type Input = z.infer<typeof input>;
type Owner = Extract<Input, { action: "setup" }>;
type SignIn = Extract<Input, { action: "login" | "activate" }>;

async function requestRegistration(body: Extract<Input, { action: "requestRegistration" }>) {
  const count = await transaction((c) =>
    c.countAttempt(digest("registration-requests"), new Date(Date.now() - 60_000)),
  );
  if (count > 60) throw new ApiError(429, "Please wait a minute and try again.");
  const hash = await passwordHash(body.password);
  const id = token();
  const update = await transaction(async (store) => {
    const before = await store.load();
    const { users, registrationRequests } = before.state;
    if (!users.length) throw new ApiError(409, "Ask your Super Admin to finish workspace setup first.");
    // A second submission must never overwrite the first employee's password.
    if (users.some((u) => u.email === body.email) || registrationRequests.some((r) => r.email === body.email)) return;
    if (registrationRequests.length >= 500) throw new ApiError(429, "Registration is busy. Contact your Super Admin.");
    await store.saveRegistrationPassword(id, hash);
    const state = produce(before.state, (draft) => {
      draft.registrationRequests.unshift({
        id,
        hasPassword: true,
        name: body.name,
        email: body.email,
        createdAt: new Date().toISOString(),
      });
      notifyRegistrations(draft);
    });
    return { before, current: await store.persist(before, state) };
  });
  if (update) {
    remember(update.current);
    void deliver(update.before, update.current).catch(() => console.warn("Registration push failed"));
  }
  // Reply identically for existing users and duplicate requests.
  return json({ ok: true }, 202);
}

async function createInvite(request: Request, body: Extract<Input, { action: "invite" }>) {
  const invite = token();
  await transaction(async (c) => {
    const { state } = await c.load();
    const actor = await actorId(c, request);
    const user = state.users.find((u) => u.id === body.userId);
    allow(state.users.some((u) => u.id === actor && u.role === "super_admin"));
    allow(user && user.status === "active" && user.id !== actor && user.email.toLowerCase() === body.email);
    const expires = new Date(Date.now() + INVITE_HOURS * 3_600_000);
    if (!(await c.invite(user.id, digest(invite), expires)))
      throw new ApiError(409, "This person already has an active login.");
  });
  return json({ invite });
}

function checkSetupAccess(request: Request, key?: string) {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "";
  const local = config.origins.some((origin) => new URL(origin).host === host) && config.localOnly;
  allow(
    config.setupKey ? key === config.setupKey : local,
    "Set up the Super Admin on localhost or provide the server setup key.",
  );
}

const loginWindowStart = () => new Date(Date.now() - config.loginWindowMinutes * 60_000);

async function countLoginAttempt(email: string) {
  const attempts = await transaction((c) => c.countAttempt(digest(email), loginWindowStart()));
  if (attempts > config.maxLoginAttempts)
    throw new ApiError(429, `Too many attempts. Wait ${config.loginWindowMinutes} minutes and try again.`);
}

async function createOwner(c: Store, body: Owner, hash: string) {
  const before = await c.load();
  if (before.state.users.length) throw new ApiError(409, "Super Admin already registered. Sign in instead.");
  const state = emptyData();
  if (body.organization) {
    state.orgSettings = {
      ...state.orgSettings,
      organization: { ...state.orgSettings.organization, name: body.organization },
    };
  }
  const owner: User = {
    id: "u_" + token(),
    role: "super_admin",
    name: body.name,
    email: body.email,
    departmentId: OWNER_DEPARTMENT,
    managedDepartmentIds: [],
    title: "Super Admin",
    workspaceIds: WORKSPACE_IDS,
    status: "active",
    avatarColor: "red",
    joinedAt: new Date().toISOString(),
  };
  state.users = [owner];
  state.currentUserId = owner.id;
  state.lastEngineRunAt = new Date().toISOString();
  const id = owner.id;
  const saved = await c.persist(before, state);
  await c.createPassword(id, hash);
  return { id, saved };
}

async function signIn(c: Store, body: SignIn, hash: string | null, portal: Portal) {
  if (body.action === "activate") {
    const before = await c.load();
    const user = before.state.users.find((u) => u.email.toLowerCase() === body.email && u.status === "active");
    allow(
      user && (await c.activate(user.id, digest(body.invite), hash!)),
      "Invite expired, already used or email doesn’t match. Ask your Super Admin for a new link.",
    );
    const state = produce(before.state, (draft) => {
      delete draft.users.find((u) => u.id === user.id)!.pendingActivation;
    });
    return { id: user.id, saved: await c.persist(before, state) };
  }
  const account = await c.login(body.email);
  if (!account) {
    const { state } = await c.load();
    const pending = state.registrationRequests.find((r) => r.email === body.email && r.hasPassword);
    if (await verify(body.password, pending && (await c.registrationPassword(pending.id)))) {
      throw new ApiError(403, "Your registration is waiting for Super Admin approval.");
    }
    throw new ApiError(401, "Email or password is incorrect.");
  }
  if (!(await verify(body.password, account.password))) {
    throw new ApiError(401, "Email or password is incorrect.");
  }
  allow(
    portalFor(account.role) === portal,
    portal === "admin" ? "Use Employee sign in for this account." : "Use Super Admin sign in for this account.",
  );

  return { id: account.userId, saved: undefined };
}

export async function POST(request: Request) {
  const body = input.parse(await readBody(request));
  const portal = requestPortal(request);
  switch (body.action) {
    case "requestRegistration":
      allow(portal === "employee");
      return requestRegistration(body);
    case "activate":
      allow(portal === "employee");
      break;
    case "logout":
      await transaction((c) => c.endSession(sessionHash(request)));
      return sessionResponse(portal);
    case "invite":
      allow(portal === "admin");
      return createInvite(request, body);
    case "setup":
      allow(portal === "admin");
      checkSetupAccess(request, body.key);
      break;
    case "login":
      await countLoginAttempt(body.email);
      break;
  }
  // Hash new passwords outside the transaction to keep the write lock short.
  const hash = body.action === "login" ? null : await passwordHash(body.password);
  const { snapshot, session } = await transaction(async (c) => {
    const { id, saved } =
      body.action === "setup" ? await createOwner(c, body, hash!) : await signIn(c, body, hash, portal);
    const expires = new Date(Date.now() + config.sessionDays * 86_400_000);
    const session = await issueSession(id, expires, portal);
    if (request.headers.has("cookie")) await c.endSession(sessionHash(request));
    await c.startSession(digest(session), id, expires, digest(body.email));
    return { snapshot: saved, session };
  });
  if (snapshot) remember(snapshot);
  return sessionResponse(portal, session);
}
