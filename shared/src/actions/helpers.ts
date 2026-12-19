import { DEFAULT_WORKSPACE } from "../config/organization";
import { uid } from "./ids";
import type { ID, Notification, Task, User, WorkspaceId } from "../types";
import type { AppState, EngineNotification } from "./types";

export const nowISO = () => new Date().toISOString();

export function getUser(s: AppState, id?: ID): User | undefined {
  return id ? s.users.find((u) => u.id === id) : undefined;
}

export function firstName(s: AppState, id?: ID): string {
  return getUser(s, id)?.name.split(" ")[0] ?? "Someone";
}

export function currentWorkspaceFor(s: AppState, fallbackUserId?: ID): WorkspaceId {
  if (s.workspace !== "all") return s.workspace;
  const u = getUser(s, fallbackUserId ?? s.currentUserId);
  return u?.workspaceIds[0] ?? DEFAULT_WORKSPACE;
}

/**
 * An identical repeat inside this window is treated as the same action:
 * double clicks, a resent form after a slow response, or a second tab.
 */
export const REPEAT_WINDOW_MS = 2 * 60_000;

export function isRecent(at: string | undefined, windowMs = REPEAT_WINDOW_MS) {
  if (!at) return false;
  const age = Date.now() - Date.parse(at);
  return age >= -windowMs && age < windowMs;
}

const sameLink = (a?: Notification["link"], b?: Notification["link"]) => a?.kind === b?.kind && a?.id === b?.id;

/** True if this user already has the same unread alert from the last few minutes. */
function alreadyNotified(s: Pick<AppState, "notifications">, n: EngineNotification) {
  // Newest first: stop as soon as items are older than the repeat window.
  for (const x of s.notifications) {
    if (!isRecent(x.createdAt)) break;
    if (
      x.userId === n.userId &&
      !x.read &&
      x.type === n.type &&
      x.title === n.title &&
      x.body === n.body &&
      sameLink(x.link, n.link)
    )
      return true;
  }
  return false;
}

const MAX_NOTIFICATIONS_PER_USER = 400;

export function pushNotification(s: Pick<AppState, "notifications">, n: EngineNotification) {
  const item: Notification = { ...n, id: uid("ntf"), createdAt: nowISO(), read: false };
  s.notifications.unshift(item);
  if (s.notifications.length > MAX_NOTIFICATIONS_PER_USER) {
    let count = 0;
    const expired = s.notifications.findIndex((x) => x.userId === n.userId && ++count > MAX_NOTIFICATIONS_PER_USER);
    if (expired >= 0) s.notifications.splice(expired, 1);
  }
}

/** Notify several users, never the actor themselves. */
export function notifyUsers(
  s: AppState,
  userIds: (ID | undefined)[],
  payload: Omit<EngineNotification, "userId">,
  opts: { includeActor?: boolean } = {},
) {
  const unique = new Set(userIds.filter(Boolean) as ID[]);
  for (const userId of unique) {
    if (!opts.includeActor && userId === s.currentUserId) continue;
    const item = { ...payload, userId };
    if (alreadyNotified(s, item)) continue;
    pushNotification(s, item);
  }
}

export function logTask(task: Task, actorId: ID, action: string, detail?: string) {
  task.activity.unshift({ id: uid("act"), actorId, action, detail, at: nowISO() });
  task.updatedAt = nowISO();
}

export function findTask(s: AppState, id: ID) {
  return s.tasks.find((t) => t.id === id);
}

export function superAdminIds(s: AppState): ID[] {
  return s.users.filter((u) => u.role === "super_admin" && u.status === "active").map((u) => u.id);
}
