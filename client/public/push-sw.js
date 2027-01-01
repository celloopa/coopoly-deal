self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let payload;
  try {
    payload = event.data?.json();
  } catch {
    payload = event.data?.text();
  }
  const { title, body, url, tag, roomCode } = payload ?? {};
  const targetUrl = url || (roomCode ? `/game/${roomCode}` : "/");
  event.waitUntil(self.registration.showNotification(title || "Deal", {
    body: body || (typeof payload === "string" && payload) || "Your game is waiting.",
    icon: "/pwa-192x192.png",
    badge: "/pwa-192x192.png",
    tag: tag || targetUrl || "deal-turn",
    renotify: true,
    data: { url: targetUrl },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const target = new URL(event.notification.data?.url || "/", self.location.origin);
    const url = target.origin === self.location.origin ? target.href : self.location.origin + "/";
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const exact = windows.find((client) => client.url === url);
    if (exact) return exact.focus();
    const sameOrigin = windows.find((client) => client.url.startsWith(self.location.origin));
    if (sameOrigin && "navigate" in sameOrigin) {
      try {
        await sameOrigin.navigate(url);
        return sameOrigin.focus();
      } catch {
        return self.clients.openWindow(url);
      }
    }
    return self.clients.openWindow(url);
  })());
});
