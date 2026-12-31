import { useCallback, useEffect, useState } from "react";

type Status = "loading" | "unsupported" | "needs-home-screen" | "denied" | "prompt" | "subscribed";
export interface TurnAlerts {
  status: Status;
  toggle: () => void;
  hint?: string;
}

const optIn = "deal-push-opted-in";
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const isStandalone = window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as { standalone?: boolean }).standalone === true;
const needsHomeScreen = isIOS && !isStandalone;
const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

function optedIn() {
  try {
    return localStorage.getItem(optIn) === "1";
  } catch {
    return false;
  }
}

function urlBase64ToUint8Array(key: string) {
  const encoded = key.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, "=")),
    char => char.charCodeAt(0));
}

let config: Promise<string | null> | undefined;
async function loadKey() {
  const response = await fetch("/api/push/public-key");
  if (!response.ok) throw new Error();
  const { enabled, publicKey } = await response.json();
  return enabled ? publicKey : null;
}

async function post(path: string, body: unknown) {
  const response = await fetch("/api/push/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error();
}

async function registerWorker() {
  // Register after the site's load-time PWA registration for this same scope.
  if (document.readyState !== "complete") {
    await new Promise(resolve => window.addEventListener("load", resolve, { once: true }));
  }
  const registration = await navigator.serviceWorker.register("/push-sw.js", { scope: "/" });
  await navigator.serviceWorker.ready;
  return registration;
}

let worker: Promise<ServiceWorkerRegistration> | undefined;
function ensureWorker() {
  worker ??= registerWorker().catch(error => {
    worker = undefined;
    throw error;
  });
  return worker;
}

export function usePushNotifications() {
  const [publicKey, setPublicKey] = useState<string | null>();
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    config ??= loadKey();
    config.then(key => {
      setPublicKey(key);
      // A reload on the lobby must also restore push for previously joined games.
      if (key && supported && !needsHomeScreen && optedIn() && Notification.permission === "granted") {
        void ensureWorker().catch(() => setError("Couldn’t restore turn alerts."));
      }
      setStatus(!key ? "unsupported" : needsHomeScreen ? "needs-home-screen" :
        !supported ? "unsupported" : Notification.permission === "denied" ? "denied" : "prompt");
    }).catch(() => setStatus("unsupported"));
  }, []);

  const subscribe = useCallback(async (roomCode: string, playerId: string) => {
    if (!publicKey) return;
    const registration = await ensureWorker();
    const subscription = await registration.pushManager.getSubscription() ??
      await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    await post("subscribe", { roomCode, playerId, subscription: subscription.toJSON() });
    localStorage.setItem(optIn, "1");
    setStatus("subscribed");
  }, [publicKey]);

  const syncRoom = useCallback(async (roomCode: string, playerId: string) => {
    if (!publicKey || !supported || needsHomeScreen || !optedIn() ||
      Notification.permission !== "granted") return;
    setError(null);
    setStatus("loading");
    try {
      await subscribe(roomCode, playerId);
    } catch {
      setStatus("prompt");
      setError("Couldn’t sync turn alerts. Try again.");
    }
  }, [publicKey, subscribe]);

  const enable = useCallback(async (roomCode: string, playerId: string) => {
    if (!publicKey || !supported || needsHomeScreen) return;
    setError(null);
    setStatus("loading");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus(permission === "denied" ? "denied" : "prompt");
        return;
      }
      await subscribe(roomCode, playerId);
    } catch {
      setStatus("prompt");
      setError("Couldn’t enable turn alerts. Try again.");
    }
  }, [publicKey, subscribe]);

  const disable = useCallback(async (roomCode: string, playerId: string) => {
    setError(null);
    setStatus("loading");
    try {
      const registration = await navigator.serviceWorker.getRegistration("/");
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        await post("unsubscribe", { roomCode, playerId, endpoint: subscription.endpoint });
        await subscription.unsubscribe();
      }
      localStorage.removeItem(optIn);
      setStatus("prompt");
    } catch {
      setStatus("subscribed");
      setError("Couldn’t disable turn alerts. Try again.");
    }
  }, []);

  return { status, enable, disable, syncRoom, error };
}
