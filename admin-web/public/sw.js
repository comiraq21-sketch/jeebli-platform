/* JEEBLI WebPush Service Worker — supports deep-linked order notifications with vibration & alert tag */
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: "جيبلي JEEBLI", body: event.data ? event.data.text() : "لديك إشعار جديد" };
  }
  const title = payload.title || "جيبلي JEEBLI";
  const orderId = payload.order_id || (payload.data && payload.data.order_id) || "";
  const deepLink = payload.deep_link || (orderId ? `/?order=${encodeURIComponent(orderId)}` : "/");

  event.waitUntil(
    self.registration.showNotification(title, {
      body: payload.body || "لديك تحديث جديد في منصة جيبلي.",
      tag: orderId ? `jeebli-order-${orderId}` : "jeebli-alert",
      vibrate: [250, 120, 250, 120, 400],
      requireInteraction: true,
      data: { url: deepLink, order_id: orderId },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientsArr) => {
      for (const client of clientsArr) {
        if ("focus" in client) {
          client.focus();
          if ("navigate" in client && targetUrl) {
            client.navigate(targetUrl);
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
