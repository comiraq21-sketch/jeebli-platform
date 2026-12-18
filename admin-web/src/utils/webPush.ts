/**
 * Real WebPush subscription helper using Service Worker (/sw.js) + VAPID public key.
 * Never fabricates synthetic tokens; returns a real PushSubscription endpoint only when
 * browser PushManager has an active subscription (or successfully subscribes via VAPID).
 */

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function getOrCreateRealWebPushEndpoint(): Promise<string | null> {
  try {
    if (
      typeof window === "undefined" ||
      typeof navigator === "undefined" ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window)
    ) {
      return null;
    }

    const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    await navigator.serviceWorker.ready;

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const vapidPublicKey =
        (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_WEB_PUSH_VAPID_PUBLIC_KEY?.trim() || "";
      if (vapidPublicKey && typeof Notification !== "undefined" && Notification.permission === "granted") {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as BufferSource,
        });
      }
    }
    return sub?.endpoint || null;
  } catch {
    return null;
  }
}
