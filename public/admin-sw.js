/* Terms Gadgets admin service worker: shows push notifications (new orders, low stock). */

self.addEventListener("push", (event) => {
  if (!event.data) return;

  let data;
  try {
    data = event.data.json();
  } catch {
    data = { title: "Terms Gadgets", body: event.data.text(), url: "/admin" };
  }

  // Only open admin pages from a notification.
  const url = typeof data.url === "string" && data.url.startsWith("/admin") ? data.url : "/admin";

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(data.title || "Terms Gadgets", {
        body: data.body || "",
        icon: "/logo.jpeg",
        badge: "/logo.jpeg",
        tag: data.tag,
        // A new notification with the same tag still alerts.
        renotify: Boolean(data.tag),
        data: { url },
      }),
      // Let open admin tabs refresh straight away: the bell, and an open
      // support conversation when the message is for it (matched by `url`).
      self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((tabs) => {
        for (const tab of tabs) tab.postMessage({ type: "admin-notification", url });
      }),
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/admin", self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (tabs) => {
      // Reuse an open admin tab if there is one.
      const adminTab = tabs.find((tab) => new URL(tab.url).pathname.startsWith("/admin"));
      if (adminTab) {
        await adminTab.focus();
        return adminTab.navigate(target);
      }
      return self.clients.openWindow(target);
    }),
  );
});
