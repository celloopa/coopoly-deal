self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let payload;
  try {
    payload = event.data?.json();
  } catch {
    payload = event.data?.text();
  }
  const { title, body, url, tag } = payload ?? {};
  event.waitUntil(self.registration.showNotification(title || "Deal", {
    body: body || (typeof payload === "string" && payload) || "Your game is waiting.",
    icon: "/pwa-192x192.png",
    badge: "/pwa-192x192.png",
    tag: tag || url || "deal-turn",
    renotify: true,
    data: { url: url || "/" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const target = new URL(event.notification.data?.url || "/", self.location.origin);
    const url = target.origin === self.location.origin ? target.href : self.location.origin + "/";
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const match = windows.find((client) => client.url === url);
    return match ? match.focus() : self.clients.openWindow(url);
  })());
});
