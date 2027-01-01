import { useCallback, useEffect, useState } from "react";

type Status = "loading" | "unsupported" | "needs-home-screen" | "denied" | "prompt" | "subscribed";
export interface TurnAlerts {
  status: Status;
  toggle: () => void;
  hint?: string;
  error?: string | null;
}

const optIn = "deal-push-opted-in";
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const isStandalone = window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as { standalone?: boolean }).standalone === true;
const needsHomeScreen = isIOS && !isStandalone;
const hasPushManager = "PushManager" in window ||
  (typeof ServiceWorkerRegistration !== "undefined" && "pushManager" in ServiceWorkerRegistration.prototype);
const supported = "serviceWorker" in navigator && "Notification" in window && hasPushManager;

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

function bytesEqual(a: Uint8Array, b: Uint8Array) {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function explainPushError(err: unknown): string {
  const name = err instanceof Error ? err.name : "";
  const message = err instanceof Error ? err.message : "";
  if (name === "NotAllowedError") {
    return "Notifications are blocked in your browser or OS settings.";
  }
  if (name === "AbortError" || /push service/i.test(message)) {
    return "Browser push service unavailable (in Brave, enable 'Use Google services for push messaging' in Settings → Privacy).";
  }
  if (name === "InvalidStateError") {
    return "Browser refused push registration (try a normal non-private window).";
  }
  if (message) {
    return `Couldn't enable turn alerts: ${message}`;
  }
  return "Couldn't enable turn alerts. Try again.";
}

let config: Promise<string | null> | undefined;
async function loadKey() {
  const response = await fetch("/api/push/public-key");
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const { enabled, publicKey } = await response.json();
  return enabled ? publicKey : null;
}

async function post(path: string, body: unknown) {
  const response = await fetch("/api/push/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.error || `HTTP ${response.status}`);
  }
}

async function waitForActive(registration: ServiceWorkerRegistration) {
  if (registration.active) return registration;
  const pending = registration.installing ?? registration.waiting;
  if (!pending) return await navigator.serviceWorker.ready;
  await new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error("Service worker activation timed out")), 8000);
    const check = () => {
      if (pending.state === "activated") {
        window.clearTimeout(timer);
        resolve();
      } else if (pending.state === "redundant") {
        window.clearTimeout(timer);
        reject(new Error("Service worker became redundant"));
      }
    };
    pending.addEventListener("statechange", check);
    check();
  });
  return registration;
}

async function registerWorker() {
  if (document.readyState !== "complete") {
    await new Promise(resolve => window.addEventListener("load", resolve, { once: true }));
  }
  const registration = await navigator.serviceWorker.register("/push-sw.js", { scope: "/" });
  await registration.update().catch(() => {});
  return waitForActive(registration);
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
  const [errorState, setErrorState] = useState<{ text: string; seq: number } | null>(null);

  const reportError = useCallback((text: string) => {
    setErrorState(prev => ({ text, seq: (prev?.seq ?? 0) + 1 }));
  }, []);

  useEffect(() => {
    config ??= loadKey();
    config.then(key => {
      setPublicKey(key);
      if (key && supported && !needsHomeScreen && optedIn() && Notification.permission === "granted") {
        void ensureWorker().catch(err => reportError(explainPushError(err)));
      }
      setStatus(!key ? "unsupported" : needsHomeScreen ? "needs-home-screen" :
        !supported ? "unsupported" : Notification.permission === "denied" ? "denied" : "prompt");
    }).catch(() => setStatus("unsupported"));
  }, [reportError]);

  const subscribe = useCallback(async (roomCode: string, playerId: string) => {
    if (!publicKey) return;
    const registration = await ensureWorker();
    const keyBytes = urlBase64ToUint8Array(publicKey);
    let subscription = await registration.pushManager.getSubscription();
    if (subscription) {
      const existingKey = subscription.options?.applicationServerKey;
      const stale = existingKey && !bytesEqual(new Uint8Array(existingKey), keyBytes);
      if (stale) {
        await subscription.unsubscribe().catch(() => {});
        subscription = null;
      }
    }
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes,
      });
    }
    const json = subscription.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
      await subscription.unsubscribe().catch(() => {});
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes,
      });
    }
    await post("subscribe", { roomCode, playerId, subscription: subscription.toJSON() });
    localStorage.setItem(optIn, "1");
    setStatus("subscribed");
  }, [publicKey]);

  const syncRoom = useCallback(async (roomCode: string, playerId: string) => {
    if (!publicKey || !supported || needsHomeScreen || !optedIn() ||
      Notification.permission !== "granted") return;
    setErrorState(null);
    setStatus("loading");
    try {
      await subscribe(roomCode, playerId);
    } catch (err) {
      setStatus("prompt");
      reportError(explainPushError(err));
    }
  }, [publicKey, subscribe, reportError]);

  const enable = useCallback(async (roomCode: string, playerId: string) => {
    if (!publicKey || !supported || needsHomeScreen) return;
    setErrorState(null);
    setStatus("loading");
    try {
      const permission = Notification.permission === "granted"
        ? "granted"
        : await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus(permission === "denied" ? "denied" : "prompt");
        if (permission === "denied") {
          reportError("Notifications are blocked in your browser settings.");
        }
        return;
      }
      await subscribe(roomCode, playerId);
    } catch (err) {
      setStatus("prompt");
      reportError(explainPushError(err));
    }
  }, [publicKey, subscribe, reportError]);

  const disable = useCallback(async (roomCode: string, playerId: string) => {
    setErrorState(null);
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
    } catch (err) {
      setStatus("subscribed");
      reportError(explainPushError(err));
    }
  }, [reportError]);

  return {
    status,
    enable,
    disable,
    syncRoom,
    error: errorState?.text ?? null,
    errorSeq: errorState?.seq ?? 0,
  };
}
