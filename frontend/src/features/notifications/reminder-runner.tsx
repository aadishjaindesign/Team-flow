"use client";

import { useEffect, useEffectEvent } from "react";
import { useDevicePush } from "./push-toggle";
import { useOpenLink } from "./notification-item";
import { usePanelRouter } from "@/lib/panel-navigation";
import { currentPortal } from "@/lib/portal";
import { toast } from "sonner";
import { timeKey } from "@shared/dates";
import { inQuietHours } from "@shared/dates";
import { DEFAULT_USER_SETTINGS } from "@shared/config/defaults";
import { useAppStore } from "@/stores/app-store";
import { useUI } from "@/stores/ui-store";
import type { UserSettings } from "@shared/types";

/** Short two-tone chime generated with Web Audio (no audio file needed). */
export function playChime() {
  try {
    const Ctx =
      window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const tone = (freq: number, start: number) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + start);
      g.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + 0.35);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + start);
      o.stop(ctx.currentTime + start + 0.4);
    };
    tone(880, 0);
    tone(1175, 0.16);
    setTimeout(() => ctx.close(), 900);
  } catch {
    /* audio not available */
  }
}

export function showBrowserNotification(title: string, body?: string, notificationId?: string, tag?: string) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const portal = currentPortal();
  const options = {
    body,
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    tag: `teamflow-${portal}-${tag || notificationId || "test"}`,
    renotify: true,
    data: { portal, notificationId },
  } as NotificationOptions;
  if (navigator.serviceWorker?.controller) {
    void navigator.serviceWorker.ready.then((reg) => reg.showNotification(title, options)).catch(() => undefined);
    return;
  }
  try {
    new Notification(title, options);
  } catch {
    // The in-app inbox is still available if the browser blocks desktop alerts.
  }
}

/** Unread count in the tab title and on the installed app icon, like a chat app. */
function useUnreadBadge() {
  const unread = useAppStore((s) => s.notifications.filter((n) => n.userId === s.currentUserId && !n.read).length);
  useEffect(() => {
    const apply = () => {
      const base = document.title.replace(/^\(\d+\+?\) /, "");
      const next = unread ? `(${unread > 99 ? "99+" : unread}) ${base}` : base;
      if (document.title !== next) document.title = next;
    };
    apply();
    // Page navigations reset the title; put the count back.
    const title = document.querySelector("title");
    const observer = title ? new MutationObserver(apply) : undefined;
    if (title) observer!.observe(title, { childList: true, characterData: true, subtree: true });
    const nav = navigator as Navigator & {
      setAppBadge?: (n: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    void (unread ? nav.setAppBadge?.(unread) : nav.clearAppBadge?.())?.catch(() => undefined);
    return () => observer?.disconnect();
  }, [unread]);
}

/** Alert once for each incoming server notification, respecting quiet hours. */
export function ReminderRunner() {
  const { status } = useDevicePush();
  const open = useOpenLink();
  const router = usePanelRouter();
  const hasPush = useEffectEvent(() => status?.enabled);
  useUnreadBadge();

  // A click on a device alert focuses this window; open the linked record here.
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent<{ type?: string; notificationId?: string }>) => {
      if (event.data?.type !== "teamflow-open") return;
      const id = event.data.notificationId;
      router.push(id ? `/notifications?open=${encodeURIComponent(id)}` : "/notifications");
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [router]);

  useEffect(() => {
    const seen = new Set(useAppStore.getState().notifications.map((n) => n.id));
    return useAppStore.subscribe((s, prev) => {
      if (s.notifications === prev.notifications) return;
      const settings: UserSettings = s.userSettings[s.currentUserId] ?? DEFAULT_USER_SETTINGS;
      const quiet =
        settings.quietHours.enabled &&
        inQuietHours(timeKey(new Date()), settings.quietHours.start, settings.quietHours.end);
      const incoming = s.notifications.filter((n) => {
        if (n.userId !== s.currentUserId || seen.has(n.id)) return false;
        seen.add(n.id);
        return !n.read && settings.categories[n.category] && Date.now() - Date.parse(n.createdAt) < 180000;
      });
      if (!incoming.length) return;
      // Web Push already alerts this device. Otherwise show the newest item while the tab is in the background.
      if (!quiet && settings.browserNotifications && document.hidden && !hasPush()) {
        const n = incoming[0]!;
        const preview = settings.pushPreview !== false;
        showBrowserNotification(
          preview ? n.title : "TeamFlow",
          preview ? n.body || undefined : "You have a new workspace update.",
          n.id,
          n.link ? `${n.link.kind}-${n.link.id}` : undefined,
        );
      }
      if (!settings.channels.inApp) return;
      for (const n of incoming) {
        if (n.type === "followup_due" && n.title === "Follow-up due now" && n.link) {
          useUI.getState().pushAlert({ followUpId: n.link.id, key: n.id });
        } else if (incoming.length <= 3)
          toast(n.title, {
            id: n.id,
            description: n.body,
            action: n.link
              ? {
                  label: "View",
                  onClick: () => {
                    useAppStore.getState().markNotificationRead(n.id);
                    open(n.link);
                  },
                }
              : undefined,
          });
      }
      if (incoming.length > 3) toast(`${incoming.length} new notifications`);
      if (quiet) return;
      if (settings.sound && !document.hidden) playChime();
    });
  }, [open]);
  return null;
}
