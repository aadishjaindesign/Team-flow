"use client";
import { useEffect } from "react";
import { refresh, useConnection } from "@/stores/app-store";
import { apiUrl, sendCredentials } from "@/lib/portal";

// Retry delays for the live stream: 1s, 2s, 4s, then every 5s.
const MIN_RETRY_MS = 1000;
const MAX_RETRY_MS = 5000;
// The API sends a ping every 10s. Longer silence means the connection died
// without an error (sleep, network switch), so it is reopened.
const STALE_MS = 25000;
// Safety net in case an event is ever missed while the stream looks open.
const POLL_MS = 30000;

export function useSession() {
  const phase = useConnection((s) => s.phase);
  useEffect(() => {
    if (phase === "loading") refresh();
    if (phase !== "ready") return;

    let stream: EventSource | undefined;
    let retryTimer: number | undefined;
    let retryMs = MIN_RETRY_MS;
    let stopped = false;
    let lastSeen = Date.now();
    const seen = () => {
      lastSeen = Date.now();
      retryMs = MIN_RETRY_MS;
    };

    // EventSource only retries by itself after a network drop. If the API
    // answers with an error (restart, deploy, proxy 502), the browser closes
    // the stream for good, so it is reopened here.
    const open = () => {
      if (stopped) return;
      window.clearTimeout(retryTimer);
      retryTimer = undefined;
      stream?.close();
      stream = new EventSource(apiUrl() + "/events", { withCredentials: sendCredentials() });
      lastSeen = Date.now();
      stream.onopen = seen;
      stream.addEventListener("ping", seen);
      stream.onmessage = (event) => {
        seen();
        useConnection.setState({ live: true });
        refresh(Number(event.data));
      };
      stream.onerror = () => {
        useConnection.setState({ live: false });
        // Catch up on anything missed while disconnected.
        refresh();
        if (stream?.readyState !== EventSource.CLOSED || retryTimer) return;
        retryTimer = window.setTimeout(open, retryMs);
        retryMs = Math.min(retryMs * 2, MAX_RETRY_MS);
      };
    };

    const onVisible = () => {
      if (document.hidden) return;
      refresh();
      // Phones and sleeping laptops often drop the stream in the background.
      if (!stream || stream.readyState === EventSource.CLOSED || Date.now() - lastSeen > STALE_MS) {
        retryMs = MIN_RETRY_MS;
        open();
      }
    };
    const onClose = (e: BeforeUnloadEvent) => {
      if (useConnection.getState().saving) e.preventDefault();
    };

    open();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onVisible);
    window.addEventListener("beforeunload", onClose);
    const check = window.setInterval(onVisible, POLL_MS);
    const watchdog = window.setInterval(() => {
      if (!document.hidden && Date.now() - lastSeen > STALE_MS) {
        useConnection.setState({ live: false });
        retryMs = MIN_RETRY_MS;
        open();
      }
    }, 5000);
    return () => {
      stopped = true;
      stream?.close();
      window.clearTimeout(retryTimer);
      window.clearInterval(check);
      window.clearInterval(watchdog);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onVisible);
      window.removeEventListener("beforeunload", onClose);
    };
  }, [phase]);
  return phase;
}
