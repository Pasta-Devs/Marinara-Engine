// Marinara's service worker: it shows message notifications where a page may not (Android Chrome, an installed app on
// iPhone), through registration.showNotification in src/lib/local-notifications.ts, and opens the app when one is
// clicked. It keeps no files and has no fetch handler, so requests go straight to the browser's own cache and the
// server, whose headers say how long a file stays (packages/server/src/platform/client-static-config.ts).

// What the Workbox worker that v1.3.0 to v2.5.4 had at this address kept: the client's files, Professor Mari's sprites
// with their expiry dates in IndexedDB, and before v1.5.0 the API's answers. Nothing else in Cache Storage is touched.
const OLD_CACHES = [`workbox-precache-v2-${self.registration.scope}`, "mari-sprites", "api-cache"];
const OLD_EXPIRY_DATES = "workbox-expiration";

// Replaces the old worker at once, also under pages it still controls.
self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(Promise.all(OLD_CACHES.map((name) => caches.delete(name))));
  // Not waited for: it finishes once the old worker's connection is closed.
  indexedDB.deleteDatabase(OLD_EXPIRY_DATES);
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      const existing = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (existing) await existing.focus();
      else await self.clients.openWindow("/");
    })(),
  );
});
