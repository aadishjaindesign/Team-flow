/* Keep private records and authenticated file downloads out of Cache Storage. */
const offlineCache = "teamflow-offline-v1";
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(offlineCache)
      .then((cache) => cache.add("/offline.html"))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});
self.addEventListener("fetch", (event) => {
  if (event.request.mode === "navigate" && !new URL(event.request.url).pathname.startsWith("/api/")) {
    event.respondWith(fetch(event.request).catch(() => caches.match("/offline.html")));
  }
});

const portalOf = (value) => (value === "admin" ? "admin" : "employee");
const inPortal = (client, portal) => new URL(client.url).pathname.startsWith("/" + portal + "/");
const windows = () => self.clients.matchAll({ type: "window", includeUncontrolled: true });

function setBadge(count) {
  if (typeof count !== "number" || !("setAppBadge" in self.navigator)) return Promise.resolve();
  return (count > 0 ? self.navigator.setAppBadge(count) : self.navigator.clearAppBadge()).catch(() => undefined);
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const portal = portalOf(event.notification.data?.portal);
  const id = event.notification.data?.notificationId;
  const target = new URL("/" + portal + "/notifications", self.location.origin);
  if (id) target.searchParams.set("open", id);
  event.waitUntil(
    windows().then(async (list) => {
      // Reuse an open TeamFlow window, like a chat app, instead of opening a new tab each time.
      const app = list.find((c) => c.url === target.href) ?? list.find((c) => inPortal(c, portal));
      if (!app) return self.clients.openWindow(target.href);
      await app.focus();
      if (app.url !== target.href) app.postMessage({ type: "teamflow-open", notificationId: id });
    }),
  );
});

self.addEventListener("push", (event) => {
  let update;
  try {
    update = event.data?.json();
  } catch {
    // Even an older push payload should lead to the notifications page.
  }
  const portal = portalOf(update?.portal);
  const notificationId = update?.notificationId;
  event.waitUntil(
    (async () => {
      await setBadge(update?.unread);
      const list = await windows();
      // The person is already looking at this conversation: the open page shows it live.
      if (update?.path) {
        const target = new URL(update.path, self.location.origin);
        const watching = list.find((c) => {
          const url = new URL(c.url);
          return (
            c.focused &&
            c.visibilityState === "visible" &&
            url.pathname === target.pathname &&
            url.search === target.search
          );
        });
        if (watching) return;
      }
      // One alert per conversation or task; a newer message replaces it and alerts again.
      const tag = "teamflow-" + portal + "-" + (update?.tag || notificationId || "test");
      const at = typeof update?.at === "number" ? update.at : Date.now();
      const options = {
        body: update?.body || "Open TeamFlow to see updates.",
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        tag,
        renotify: true,
        timestamp: at,
        vibrate: [120, 60, 120],
        data: { portal, notificationId },
      };
      // Push services may deliver out of order. Keep the newest message on screen.
      const shown = await self.registration.getNotifications({ tag });
      const newer = shown.find((n) => n.timestamp > at);
      if (newer) {
        await self.registration.showNotification(newer.title, {
          ...options,
          body: newer.body,
          timestamp: newer.timestamp,
          renotify: false,
          data: newer.data,
        });
        return;
      }
      await self.registration.showNotification(update?.title || "TeamFlow", options);
    })(),
  );
});
