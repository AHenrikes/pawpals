self.addEventListener("push", (event) => {
  const alert = event.data?.json();
  if (!alert) return;
  event.waitUntil(
    self.registration.showNotification("Pawpals", {
      body: alert.body,
      tag: alert.tag,
      icon: "/icons/pawpals-192.png",
      data: { url: alert.url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(
    event.notification.data?.url ?? "/messages",
    self.location.origin,
  );
  if (url.origin !== self.location.origin || url.pathname !== "/messages")
    return;
  event.waitUntil(self.clients.openWindow(url.href));
});
