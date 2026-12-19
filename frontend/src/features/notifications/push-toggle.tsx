"use client";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import axios from "axios";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/controls";
import { Bell, X } from "@/components/ui/icons";
import { api, errorText } from "@/api/client";
import { useAppStore, useCurrentUser } from "@/stores/app-store";
import { currentPortal } from "@/lib/portal";

function matches(subscription: PushSubscription | null, key: string) {
  const bytes = subscription?.options.applicationServerKey;
  if (!bytes) return false;
  return (
    btoa(String.fromCharCode(...new Uint8Array(bytes)))
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replace(/=+$/, "") === key
  );
}

async function deviceId(endpoint: string) {
  const bytes = new TextEncoder().encode(currentPortal() + ":" + endpoint);
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}

async function subscribe(manager: PushManager, key: string, userId: string) {
  let current = await manager.getSubscription();
  if (current && !matches(current, key)) {
    await current.unsubscribe();
    current = null;
  }
  const subscription = current ?? (await manager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
  await api.post("/push", { userId, subscription: subscription.toJSON() });
}

type Status = { key: string; manager: PushManager; enabled: boolean };
type PushState = {
  status?: Status;
  reason?: string;
  busy: boolean;
  dismissed: boolean;
  dismiss: () => void;
  toggle: (on: boolean) => Promise<void>;
  test: () => Promise<void>;
};
const PushContext = createContext<PushState | null>(null);
export const useDevicePush = () => useContext(PushContext)!;

// One subscription belongs to this browser origin. Each portal signs up
// separately and only a previous opt-in for this user may be restored.
export function PushProvider({ children }: { children: ReactNode }) {
  const { id } = useCurrentUser();
  const preference = "teamflow-push-" + id;
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(preference) === "off");
  const [status, setStatus] = useState<Status>();
  const [reason, setReason] = useState<string>();
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let version = 0;
    async function check() {
      if (locked.current) return;
      const request = ++version;
      const stale = () => cancelled || request !== version || locked.current;
      if (!window.isSecureContext) return setReason("Use HTTPS or localhost to enable alerts.");
      if (!("serviceWorker" in navigator)) return setReason("Service workers are unavailable in this browser.");
      await navigator.serviceWorker.register("/sw.js");
      if (!("PushManager" in window && "Notification" in window)) {
        return setReason("Use a browser that supports Web Push. On iPhone, open TeamFlow from the Home Screen.");
      }
      const { data } = await api.get<{ key?: string; device?: string }>("/push");
      if (stale()) return;
      if (!data.key) return setReason("Check the VAPID keys and contact on the server.");
      const manager = (await navigator.serviceWorker.ready).pushManager;
      const current = await manager.getSubscription();
      const allowed = Notification.permission === "granted";
      let enabled = !!(
        allowed &&
        current &&
        matches(current, data.key) &&
        data.device === (await deviceId(current.endpoint))
      );
      if (stale()) return;
      const choice = localStorage.getItem(preference);
      // Permission already granted for this site: connect this account unless it opted out here.
      if (choice !== "off" && allowed && !enabled) {
        try {
          await subscribe(manager, data.key, id);
          enabled = true;
        } catch {
          // Some browsers need a fresh click after a subscription expires.
        }
      }
      if (!stale()) {
        setStatus({ key: data.key, manager, enabled });
        setDismissed(choice === "off");
        setReason(undefined);
      }
    }
    function refresh() {
      void check().catch((err) => {
        if (!cancelled)
          setReason(axios.isAxiosError(err) ? errorText(err) : "Could not check device alerts. Reload to retry.");
      });
    }
    const sync = (e: StorageEvent) => {
      if (e.key === preference) refresh();
    };
    refresh();
    window.addEventListener("storage", sync);
    window.addEventListener("online", refresh);
    return () => {
      cancelled = true;
      window.removeEventListener("storage", sync);
      window.removeEventListener("online", refresh);
    };
  }, [id, preference]);

  function dismiss() {
    localStorage.setItem(preference, "off");
    setDismissed(true);
  }

  async function toggle(on: boolean) {
    if (!status || locked.current) return;
    locked.current = true;
    setBusy(true);
    try {
      if (on) {
        const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
        if (permission !== "granted") {
          toast.error("Allow notifications in browser site settings, then try again.");
          return;
        }
        await subscribe(status.manager, status.key, id);
        localStorage.setItem(preference, "on");
        setDismissed(false);
        // Turning alerts on here also covers the open-tab notifications.
        const store = useAppStore.getState();
        if (store.userSettings[id]?.browserNotifications === false)
          store.updateUserSettings({ browserNotifications: true });
      } else {
        const current = await status.manager.getSubscription();
        const { data } = await api.post("/push", { userId: id, subscription: null });
        dismiss();
        // Another account in the other portal may still use this subscription.
        if (data.unsubscribe) await current?.unsubscribe().catch(() => false);
      }
      setStatus({ ...status, enabled: on });
      toast.success(on ? "Push enabled on this device" : "Push disabled on this device");
    } catch (err) {
      toast.error(
        axios.isAxiosError(err)
          ? errorText(err)
          : "Use a regular browser window, allow notifications and check your connection to the push service.",
      );
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  async function test() {
    if (!status?.enabled || locked.current) return;
    locked.current = true;
    setBusy(true);
    try {
      await api.post("/push", { action: "test" });
      toast.success("Push service accepted the test. Check your device notifications.");
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 410) setStatus({ ...status, enabled: false });
      toast.error(errorText(err));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  return (
    <PushContext.Provider value={{ status, reason, busy, dismissed, dismiss, toggle, test }}>
      {children}
    </PushContext.Provider>
  );
}

export function PushPrompt({ dashboard = false }: { dashboard?: boolean }) {
  const { status, busy, dismissed, dismiss, toggle } = useDevicePush();
  if (!status || status.enabled || (dashboard && dismissed)) return null;
  return (
    <section
      className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-4 shadow-card"
      aria-label="Device notifications"
    >
      <span className="flex size-9 items-center justify-center rounded-xl bg-brand-soft text-brand">
        <Bell className="size-5" />
      </span>
      <div className="min-w-40 flex-1">
        <h2 className="text-sm font-medium">Get alerts when TeamFlow is closed</h2>
        <p className="mt-0.5 text-xs text-fg-2">
          Allow notifications for task updates, replies and reminders on this device.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Button variant="primary" size="sm" disabled={busy} onClick={() => toggle(true)}>
          {busy ? "Connecting…" : "Enable notifications"}
        </Button>
        {dashboard && (
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={busy}
            onClick={dismiss}
            aria-label="Dismiss device notifications prompt"
          >
            <X />
          </Button>
        )}
      </div>
    </section>
  );
}

/** One-line reminder inside the bell popover while this device gets no alerts. */
export function PushHint() {
  const { status, busy, toggle } = useDevicePush();
  if (!status || status.enabled) return null;
  return (
    <div className="flex items-center gap-2 border-b border-line bg-brand-soft/60 px-4 py-2.5 text-xs text-fg-2">
      <Bell className="size-4 shrink-0 text-brand" />
      <span className="flex-1">
        Alerts are off on this device. Turn them on to get replies even when TeamFlow is closed.
      </span>
      <Button size="sm" variant="primary" disabled={busy} onClick={() => toggle(true)}>
        {busy ? "…" : "Turn on"}
      </Button>
    </div>
  );
}

export function PushToggle({ onPermission }: { onPermission: (permission: NotificationPermission) => void }) {
  const { status, busy, reason, toggle, test } = useDevicePush();
  if (!status) return <p className="max-w-52 text-xs text-fg-2">{reason ?? "Checking push support…"}</p>;
  return (
    <div className="flex items-center gap-3">
      {busy && (
        <span role="status" className="text-xs text-fg-2">
          Please wait…
        </span>
      )}
      {status.enabled && (
        <Button size="sm" disabled={busy} onClick={test}>
          Test push
        </Button>
      )}
      <Switch
        aria-label="Web Push on this device"
        disabled={busy}
        checked={status.enabled}
        onCheckedChange={async (on) => {
          await toggle(on);
          onPermission(Notification.permission);
        }}
      />
    </div>
  );
}
