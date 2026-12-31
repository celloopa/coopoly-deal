export type AnalyticsEvent = {
  event: string;
  properties?: Record<string, unknown>;
};

export type AnalyticsPerson = {
  account_kind?: "tester" | "admin";
};
