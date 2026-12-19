import { sendNotification } from "web-push";
import { createECDH } from "node:crypto";
import type { Device } from "./database/accounts";
import { ApiError } from "./http";
import { timeKey } from "@shared/dates";
import { inQuietHours } from "@shared/dates";
import { DEFAULT_USER_SETTINGS } from "@shared/config/defaults";
import { pushNotification } from "@shared/actions/helpers";
import type { AppData } from "@shared/actions/types";
import type { Snapshot } from "./database/workspace";
import { transaction } from "./database/transaction";
import { project } from "./view";
import { portalFor, type Portal } from "@shared/portal";
import type { Notification } from "@shared/types";

export function notifyRegistrations(state: AppData) {
  const admins = state.users.filter((user) => user.role === "super_admin" && user.status === "active");
  if (!admins.length) return;
  for (const request of [...state.registrationRequests].reverse()) {
    if (request.notified) continue;
    for (const admin of admins) {
      pushNotification(state, {
        userId: admin.id,
        registrationId: request.id,
        type: "system",
        category: "approvals",
        title: "Employee registration request",
        body: request.name + " requested access. Review in Team Members.",
        link: { kind: "page", id: "/team" },
      });
    }
    request.notified = true;
  }
}

export function vapid() {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const contact = process.env.VAPID_CONTACT?.trim();
  if (!publicKey || !privateKey || !contact) return;
  const subject = /^[^\s:@]+@[^\s@]+$/.test(contact) ? "mailto:" + contact : contact;
  if (!/^mailto:[^@\s]+@[^@\s]+$/.test(subject) && !(subject.startsWith("https://") && URL.canParse(subject))) return;
  try {
    const pair = createECDH("prime256v1");
    if (!/^[\w-]{43}$/.test(privateKey)) return;
    pair.setPrivateKey(privateKey, "base64url");
    if (pair.getPublicKey().toString("base64url") === publicKey) return { publicKey, privateKey, subject };
  } catch {
    return;
  }
}

export function supportedEndpoint(endpoint: string) {
  try {
    const url = new URL(endpoint);
    return (
      url.protocol === "https:" &&
      !url.port &&
      !url.username &&
      !url.password &&
      (["fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com"].includes(url.hostname) ||
        // Chromium for Testing also uses Google's staging FCM endpoint.
        (url.hostname === "jmt17.google.com" && url.pathname.startsWith("/fcm/send/")))
    );
  } catch {
    return false;
  }
}

/** What the service worker shows. Built on the server so each user's preview setting applies. */
export type PushMessage = {
  title: string;
  body: string;
  portal: Portal;
  notificationId?: string;
  /** Alerts for one conversation or task replace each other, like a chat app. */
  tag?: string;
  /** In-app path of the linked record, used to skip alerts for the screen already open. */
  path?: string;
  unread?: number;
  /** When the alert was created, so a late delivery never replaces a newer message. */
  at?: number;
};

export async function sendPush(
  { device, subscription }: Device,
  message: PushMessage,
  vapidDetails: NonNullable<ReturnType<typeof vapid>>,
) {
  if (!supportedEndpoint(subscription.endpoint)) throw new ApiError(400, "Unsupported push provider.");
  try {
    await sendNotification(subscription, JSON.stringify(message), {
      vapidDetails,
      // Keep alerts for a phone that is offline or asleep for up to a day.
      TTL: 24 * 3600,
      urgency: "high",
      timeout: 6000,
    });
  } catch (error) {
    const code = (error as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) {
      await transaction((c) => c.removePush(device));
      throw new ApiError(410, "This subscription expired. Turn push on again.");
    }
    if (code === 401 || code === 403) throw new ApiError(502, "Push service rejected the VAPID configuration.");
    throw new ApiError(502, "Push service unavailable. Please try again.");
  }
}

// Used when the user hides previews: no names, messages or task details.
export function pushText(item: Notification) {
  if (item.registrationId) return "A new employee registration needs review.";
  switch (item.type) {
    case "query_new":
      return "You have a new private query.";
    case "query_reply":
      return "You have a new help desk update.";
    case "task_assigned":
      return "A task was assigned to you.";
    case "comment":
      return "You have a new task comment.";
    case "mention":
      return "Someone mentioned you in a task.";
    case "task_submitted":
      return "Work is ready for review.";
    case "revision_requested":
      return "A task needs changes.";
    case "task_approved":
      return "Your work was approved.";
    default:
      return "You have a new workspace update.";
  }
}

function linkPath(item: Notification, portal: Portal) {
  const link = item.link;
  if (!link) return;
  if (link.kind === "query") return `/${portal}/help-desk?q=${link.id}`;
  if (link.kind === "page") return `/${portal}${link.id}`;
}

/** Chat-style alert: who and what, unless the user hid previews on their lock screen. */
export function pushMessage(item: Notification, portal: Portal, preview: boolean, unread: number): PushMessage {
  const text = item.body?.trim();
  return {
    title: preview ? item.title : "TeamFlow",
    body: preview && text ? (text.length > 180 ? text.slice(0, 179) + "…" : text) : pushText(item),
    portal,
    notificationId: item.id,
    tag: item.link ? `${item.link.kind}-${item.link.id}` : item.id,
    path: linkPath(item, portal),
    unread,
    at: Date.parse(item.createdAt),
  };
}

// Push is opt-in per signed-in device. Like a chat app, the alert shows who
// and what (users can hide previews in Settings). Only records the recipient
// may open are announced; the app fetches the filtered records on open.
export async function deliver(before: Snapshot, after: Snapshot) {
  const vapidDetails = vapid();
  if (!vapidDetails || before.state.notifications === after.state.notifications) return;
  const existing = new Set(before.state.notifications.map((n) => n.id));
  const state = after.state;
  const recipients = new Map<string, PushMessage>();
  const skipped = new Set<string>();
  for (const item of state.notifications) {
    if (existing.has(item.id) || item.read || recipients.has(item.userId) || skipped.has(item.userId)) continue;
    const user = state.users.find((u) => u.id === item.userId && u.status === "active");
    if (!user) continue;
    const config = { ...DEFAULT_USER_SETTINGS, ...state.userSettings[item.userId] };
    if (!config.categories[item.category]) continue;
    const { enabled, start, end } = config.quietHours;
    if (enabled && inQuietHours(timeKey(new Date()), start, end)) {
      skipped.add(item.userId);
      continue;
    }
    // Only alert about records this account may open, then show its unread count on the app icon.
    const inbox = project(state, item.userId).notifications;
    if (!inbox.some((n) => n.id === item.id)) continue;
    const unread = inbox.filter((n) => !n.read).length;
    recipients.set(item.userId, pushMessage(item, portalFor(user.role), config.pushPreview !== false, unread));
  }
  if (!recipients.size) return;
  const rows = await transaction((c) => c.pushTargets([...recipients.keys()]));
  await Promise.all(
    rows.map(({ userId, push }) => {
      return sendPush(push, recipients.get(userId)!, vapidDetails).catch((err) =>
        console.warn("Push delivery failed", err instanceof ApiError ? err.message : "Unknown error"),
      );
    }),
  );
}
