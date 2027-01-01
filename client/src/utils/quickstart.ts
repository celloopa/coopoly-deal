const SEEN_KEY = "deal-quickstart-seen";

export function shouldShowQuickStart(): boolean {
  try {
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(window.location.search);
    if (params.get("quickstart") === "1") return true;
    if (localStorage.getItem(SEEN_KEY) === "1") return false;
    const rawSettings = localStorage.getItem("coopoly-settings");
    if (rawSettings) {
      const parsed = JSON.parse(rawSettings);
      if (parsed?.state?.playerName?.trim()) return false;
    }
    const rawSeats = localStorage.getItem("deal-seats");
    if (rawSeats) {
      const seats = JSON.parse(rawSeats);
      if (seats && typeof seats === "object" && Object.keys(seats).length > 0) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

export function markQuickStartSeen(): void {
  try {
    localStorage.setItem(SEEN_KEY, "1");
  } catch {
    return;
  }
}
