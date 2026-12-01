import { useMemo, useState } from "react";
import { Activity, Database, ExternalLink, Gauge, Pause, Play, RefreshCw, Server, Timer, TriangleExclamationPoint } from "lucide-react";
import { apiBaseUrl } from "../../api/client";
import { MultiLine, Panel, StatTile } from "../../components/charts";
import { Button, PageHeader } from "../../components/ui";
import { GRAFANA_DASHBOARDS, GRAFANA_RANGES, grafanaBaseUrl, grafanaDashboardUrl, grafanaEmbedUrl } from "../../lib/grafana";
import { summarize, useProbes } from "../../lib/probes";

const INTERVALS = [
  { ms: 5_000, label: "5 s" },
  { ms: 15_000, label: "15 s" },
  { ms: 30_000, label: "30 s" },
] as const;

const ms = (v: number | null) => (v === null ? "—" : `${v} ms`);
const pct = (v: number | null) => (v === null ? "—" : `${v}%`);

export function MonitoringPage() {
  const [intervalMs, setIntervalMs] = useState<number>(15_000);
  const [paused, setPaused] = useState(false);
  const { samples, running, probeNow, clear } = useProbes(intervalMs, paused);
  const summary = useMemo(() => summarize(samples), [samples]);
  const chart = useMemo(
    () =>
      samples.map((s) => ({
        time: new Date(s.at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
        api: s.apiOk ? s.apiMs : null,
        db: s.dbOk ? s.dbMs : null,
      })),
    [samples],
  );
  const failures = samples.filter((s) => !s.apiOk || !s.dbOk).slice(-6).reverse();
  const last = samples[samples.length - 1];

  return (
    <>
      <PageHeader
        title="Monitoring"
        description="Live round-trip checks from this browser, and the Grafana dashboards for what only the server can measure."
        actions={
          <>
            <div className="flex rounded-xl border border-white/80 bg-white/50 p-0.5" role="radiogroup" aria-label="Probe interval">
              {INTERVALS.map((i) => (
                <button
                  key={i.ms}
                  role="radio"
                  aria-checked={intervalMs === i.ms}
                  onClick={() => setIntervalMs(i.ms)}
                  className={`rounded-lg px-2.5 py-1.5 text-sm ${intervalMs === i.ms ? "bg-brand-700 font-medium text-white" : "text-slate-600 hover:bg-white/80"}`}
                >
                  {i.label}
                </button>
              ))}
            </div>
            <Button onClick={() => setPaused((p) => !p)}>
              {paused ? <Play className="h-4 w-4" aria-hidden="true" /> : <Pause className="h-4 w-4" aria-hidden="true" />}
              {paused ? "Resume" : "Pause"}
            </Button>
            <Button onClick={probeNow} busy={running}>
              {!running && <RefreshCw className="h-4 w-4" aria-hidden="true" />}
              Check now
            </Button>
          </>
        }
      />

      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatTile
            label="API"
            icon={Server}
            value={!last ? "…" : last.apiOk ? "Online" : "Offline"}
            tone={last && !last.apiOk ? "warn" : "default"}
            hint={`${pct(summary.apiAvailability)} of ${summary.samples} checks answered`}
          />
          <StatTile
            label="Database"
            icon={Database}
            value={!last ? "…" : last.dbOk ? "Up" : "Down"}
            tone={last && !last.dbOk ? "warn" : "default"}
            hint={`${pct(summary.dbAvailability)} of checks · p95 ${ms(summary.p95DbMs)}`}
          />
          <StatTile
            label="API round trip"
            icon={Timer}
            value={ms(summary.lastApiMs)}
            trend={samples.length > 1 ? samples.slice(-12).map((s) => s.apiMs ?? 0) : undefined}
            hint={`median ${ms(summary.medianApiMs)} · p95 ${ms(summary.p95ApiMs)}`}
          />
          <StatTile label="Failed checks" icon={TriangleExclamationPoint} value={String(summary.failures)} tone={summary.failures ? "warn" : "default"} hint={`in this window of ${summary.samples}`} />
        </div>

        <div className="grid gap-6 xl:grid-cols-3">
          <Panel
            className="xl:col-span-2"
            title="Round-trip time"
            subtitle={`From this browser to ${apiBaseUrl() || "the API"}, every ${intervalMs / 1000} s${paused ? " (paused)" : ""}`}
            icon={Activity}
            actions={
              samples.length > 0 && (
                <button onClick={clear} className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-white/70 hover:text-slate-700">
                  Clear
                </button>
              )
            }
            footnote="Includes network time to the API, so it reads higher than server-side latency. Gaps are failed checks. Nothing is stored: the window starts fresh each visit."
          >
            {samples.length < 2 ? (
              <p className="py-16 text-center text-sm text-slate-500">Collecting samples…</p>
            ) : (
              <MultiLine
                data={chart}
                xKey="time"
                unit=" ms"
                series={[
                  { key: "api", name: "API health check" },
                  { key: "db", name: "Database check" },
                ]}
              />
            )}
          </Panel>

          <Panel title="Recent failures" icon={TriangleExclamationPoint}>
            {failures.length === 0 ? (
              <p className="rounded-xl border border-dashed border-emerald-300 bg-emerald-50/50 px-4 py-8 text-center text-sm text-emerald-800">
                No failed checks {samples.length ? "in this window" : "yet"}.
              </p>
            ) : (
              <ul className="space-y-2 text-sm">
                {failures.map((f) => (
                  <li key={f.at} className="rounded-xl border border-red-200/70 bg-red-50/60 px-3 py-2">
                    <p className="font-medium text-red-800">
                      {!f.apiOk ? "API" : "Database"} check failed · {new Date(f.at).toLocaleTimeString()}
                    </p>
                    {f.error && <p className="mt-0.5 text-xs break-words text-red-700">{f.error}</p>}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>

        <GrafanaSection />
      </div>
    </>
  );
}

function GrafanaSection() {
  const base = grafanaBaseUrl();
  const [uid, setUid] = useState<string>(GRAFANA_DASHBOARDS[0].uid);
  const [from, setFrom] = useState<string>("now-6h");
  const dashboard = GRAFANA_DASHBOARDS.find((d) => d.uid === uid) ?? GRAFANA_DASHBOARDS[0];

  if (!base) {
    return (
      <Panel title="Grafana dashboards" subtitle="JVM, HTTP traffic, connection pool and PostgreSQL" icon={Gauge}>
        <div className="space-y-3 text-sm text-slate-600">
          <p>
            The server-side dashboards come from the Prometheus and Grafana stack in this repository's <code className="text-xs">monitoring/</code> folder. To show them
            here:
          </p>
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>
              Start the stack: <code className="rounded bg-white/70 px-1.5 py-0.5 text-xs">cd monitoring &amp;&amp; docker compose up -d</code> (see monitoring/README.md for
              pointing it at your API and database).
            </li>
            <li>
              Set <code className="rounded bg-white/70 px-1.5 py-0.5 text-xs">VITE_GRAFANA_URL</code> in <code className="text-xs">.env.local</code>, or the{" "}
              <code className="text-xs">GRAFANA_URL</code> repository variable for GitHub Pages, e.g. <code className="text-xs">http://localhost:3000</code>.
            </li>
            <li>Rebuild or restart the console; the dashboards then appear on this page.</li>
          </ol>
        </div>
      </Panel>
    );
  }

  return (
    <Panel
      title="Grafana dashboards"
      subtitle={dashboard.description}
      icon={Gauge}
      actions={
        <a
          href={grafanaDashboardUrl(base, dashboard.uid, from)}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-brand-700 hover:bg-white/70"
        >
          Open in Grafana <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      }
    >
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Dashboard">
          {GRAFANA_DASHBOARDS.map((d) => (
            <button
              key={d.uid}
              role="tab"
              aria-selected={d.uid === uid}
              onClick={() => setUid(d.uid)}
              className={`rounded-full px-3 py-1 text-sm ${d.uid === uid ? "bg-brand-700 text-white" : "border border-white/80 bg-white/60 text-slate-700 hover:bg-white"}`}
            >
              {d.title}
            </button>
          ))}
        </div>
        <select className="input ml-auto w-auto" aria-label="Time range" value={from} onChange={(e) => setFrom(e.target.value)}>
          {GRAFANA_RANGES.map((r) => (
            <option key={r.value} value={r.value}>
              Last {r.label}
            </option>
          ))}
        </select>
      </div>
      <div className="overflow-hidden rounded-xl border border-white/70 bg-white">
        <iframe key={`${uid}-${from}`} title={`Grafana: ${dashboard.title}`} src={grafanaEmbedUrl(base, dashboard.uid, from)} className="h-[920px] w-full" loading="lazy" />
      </div>
      <p className="mt-3 text-xs text-slate-500">
        Blank frame? Grafana must allow embedding (GF_SECURITY_ALLOW_EMBEDDING) and anonymous viewing, which the monitoring/ stack sets up; see monitoring/README.md.
      </p>
    </Panel>
  );
}
