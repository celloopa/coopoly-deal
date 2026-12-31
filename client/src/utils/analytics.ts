import {
  createTracker,
  isSlug,
  posthogOptions,
  type EventName,
  type Tracker,
} from "@cello-kit/analytics";

const events = new Set<string>(["app_opened", "page_view", "cta_click"] satisfies EventName[]);
const recentViews = new Map<string, number>();
let started = false;
let tracker: Tracker | undefined;
let pending: Array<(client: Tracker) => void> | undefined = [];

export function normalizeAnalyticsPath(pathname: string): string {
  return pathname.split(/[?#]/, 1)[0].split("/").slice(0, 2).join("/") || "/";
}

function send(capture: (client: Tracker) => void): void {
  if (import.meta.env.DEV) return;
  if (tracker) capture(tracker);
  else pending?.push(capture);
}

async function loadAnalytics(): Promise<void> {
  try {
    const response = await fetch("/api/analytics-config");
    if (!response.ok) return;
    const { enabled, key } = await response.json();
    if (!enabled || typeof key !== "string" || !key.trim()) return;

    const { default: posthog } = await import("posthog-js");
    posthog.init(key, {
      ...posthogOptions({ kind: "public", region: "us", replay: false, heatmaps: false }),
      advanced_disable_flags: true,
      // PostHog adds raw URLs and referrers even to manually tracked events;
      // keep non-PII device/viewport fields so screen sizes work while never leaking room codes or replay hashes.
      before_send({ event, properties, uuid, timestamp }) {
        if (!events.has(event)) return null;
        const {
          token,
          distinct_id,
          $cookieless_mode,
          $process_person_profile,
          $os,
          $browser,
          $device_type,
          $viewport_width,
          $viewport_height,
          $screen_width,
          $screen_height,
          site,
          path,
          cta,
        } = properties;
        return {
          event,
          uuid,
          timestamp,
          properties: {
            token,
            distinct_id,
            $cookieless_mode,
            $process_person_profile,
            $os,
            $browser,
            $device_type,
            $viewport_width,
            $viewport_height,
            $screen_width,
            $screen_height,
            site,
            path,
            cta,
          },
        };
      },
    });
    tracker = createTracker({ site: "deal", client: posthog });
    for (const capture of pending ?? []) capture(tracker);
  } catch {
    // A blocked SDK or unavailable config must never interrupt the game.
    tracker = undefined;
  } finally {
    pending = undefined;
  }
}

export function initAnalytics(): void {
  if (import.meta.env.DEV || started) return;
  started = true;
  send((client) => client.track("app_opened"));

  function schedule() {
    if (window.requestIdleCallback) window.requestIdleCallback(loadAnalytics, { timeout: 2000 });
    else window.setTimeout(loadAnalytics, 0);
  }

  if (document.readyState === "complete") schedule();
  else window.addEventListener("load", schedule, { once: true });
}

export function trackPageView(pathname: string): void {
  if (import.meta.env.DEV) return;
  const path = normalizeAnalyticsPath(pathname);
  const now = performance.now();
  for (const [previous, time] of recentViews) {
    if (now - time >= 1000) recentViews.delete(previous);
  }
  if (recentViews.has(path)) return;
  recentViews.set(path, now);
  send((client) => client.track("page_view", { path }));
}

export function trackCta(cta: string, pathname?: string): void {
  if (import.meta.env.DEV || !isSlug(cta)) return;
  const path = normalizeAnalyticsPath(pathname ?? location.pathname);
  send((client) => client.track("cta_click", { cta, path }));
}
