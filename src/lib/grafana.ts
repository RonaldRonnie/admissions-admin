/**
 * Grafana, for server-side monitoring the browser can't see (JVM, HTTP throughput, connection
 * pool, PostgreSQL). The stack and these dashboards are provisioned from monitoring/; the console
 * only embeds them. Set VITE_GRAFANA_URL (the GRAFANA_URL repository variable on Pages) to enable.
 */
export function grafanaBaseUrl(): string {
  const configured = import.meta.env.VITE_GRAFANA_URL as string | undefined;
  return (configured ?? "").trim().replace(/\/+$/, "");
}

/** The dashboards monitoring/grafana/dashboards provisions, by their fixed uid. */
export const GRAFANA_DASHBOARDS = [
  { uid: "admissions-overview", title: "System overview", description: "Availability, request rate, errors, latency, JVM and connection pool" },
  { uid: "admissions-database", title: "Database", description: "PostgreSQL connections, transactions, cache hit ratio and size" },
] as const;

export const GRAFANA_RANGES = [
  { value: "now-1h", label: "1 hour" },
  { value: "now-6h", label: "6 hours" },
  { value: "now-24h", label: "24 hours" },
  { value: "now-7d", label: "7 days" },
] as const;

/** A kiosk-mode (chrome-less) dashboard URL for an iframe. */
export function grafanaEmbedUrl(base: string, uid: string, from: string, refresh = "30s"): string {
  const params = new URLSearchParams({ orgId: "1", from, to: "now", refresh, theme: "light" });
  return `${base}/d/${encodeURIComponent(uid)}/?${params}&kiosk`;
}

/** The same dashboard in Grafana itself, for drilling in. */
export function grafanaDashboardUrl(base: string, uid: string, from: string): string {
  return `${base}/d/${encodeURIComponent(uid)}/?${new URLSearchParams({ orgId: "1", from, to: "now" })}`;
}
