# Monitoring: Prometheus and Grafana

This folder runs the server-side monitoring for the Admissions Core API: what the admin console
can't measure from a browser. The console's **Monitoring** page embeds the two dashboards
provisioned here.

| Service | What it collects |
|---|---|
| Prometheus | Scrapes everything below every 15 s and keeps 30 days |
| Blackbox exporter | Uptime and response time of the URLs in `prometheus/targets/probes.yml`; needs no API changes |
| Spring Boot Actuator (in the API) | HTTP request rate, errors and latency, JVM memory, CPU, threads, GC, HikariCP pool, logged errors |
| postgres_exporter | PostgreSQL connections, transactions, cache hit ratio, size, locks, deadlocks |
| Grafana | **Admissions — System overview** (`admissions-overview`) and **Admissions — Database** (`admissions-database`) |

## Start it

```bash
cd monitoring
cp .env.example .env            # set GRAFANA_ADMIN_PASSWORD and POSTGRES_EXPORTER_DSN
docker compose up -d
```

Grafana opens on http://localhost:3000 with the overview as its home page. Then point the console at
it with `VITE_GRAFANA_URL=http://localhost:3000` in `.env.local` (or the `GRAFANA_URL` repository
variable for GitHub Pages) and restart or rebuild it.

## Point it at your API and database

- **API metrics:** `prometheus/targets/api.yml`, the API's `host:port`. The default,
  `host.docker.internal:8080`, is an API running on the same machine.
- **Uptime probes:** `prometheus/targets/probes.yml`, full URLs. `/api/public/health` answers
  anonymously in every profile. With the prod profile, `/actuator/health/readiness` also checks
  the database. Add the published console's URL to watch it too.
- **Database:** `POSTGRES_EXPORTER_DSN` in `.env`. Use a read-only login:

  ```sql
  CREATE USER monitoring WITH PASSWORD '...';
  GRANT pg_monitor TO monitoring;
  ```

  On Render, use the external connection string and `sslmode=require`.

Prometheus re-reads the target files every minute, so you don't need to restart it.

## Let Prometheus read the API's metrics

Admissions-Core publishes `/actuator/prometheus` (Micrometer's Prometheus registry, with a latency
histogram for the p95 panels). Only ADMIN users can read it until you give the scraper its own
credential:

1. Pick a password of 16 characters or more, e.g. `openssl rand -base64 24`.
2. Set it on the API as `METRICS_SCRAPE_PASSWORD` (Render environment, `.env`, or the Kubernetes
   secret) and restart the API.
3. Put the same value in `prometheus/secrets/metrics-password` here. The folder is git-ignored.

   ```bash
   printf '%s' 'the-password' > prometheus/secrets/metrics-password
   ```

Prometheus sends it as HTTP Basic, user `prometheus`. It opens `/actuator/prometheus` and nothing
else; the rest of `/actuator` stays ADMIN-only. For an API on HTTPS, add `scheme: https` to the
`admissions-api` job in `prometheus/prometheus.yml`.

Until this is done, the probes and the database dashboard still work, but the HTTP, JVM and
connection-pool panels stay empty and *API scrape* reads DOWN.

## Embedding in the console, and who can see it

The console shows the dashboards in an iframe, so `docker-compose.yml` turns on
`GF_SECURITY_ALLOW_EMBEDDING` and **anonymous read-only viewers**. Anyone who can reach Grafana
can then *view* the dashboards, but not edit them, and they show no personal data. Even so:

- Keep Grafana on a private network or VPN, or behind your single sign-on proxy, and
- if you don't embed it, set `GRAFANA_ALLOW_EMBEDDING=false` and `GRAFANA_ANONYMOUS_VIEWERS=false`
  in `.env`.

A console served over HTTPS (GitHub Pages) can only embed a Grafana that is also on **HTTPS**:
browsers block mixed content, and the frame stays blank.

## Editing the dashboards

The dashboards are provisioned read-only from `grafana/dashboards/*.json`. To change one, edit it
in Grafana with *Save as* to a copy, export the JSON, and replace the file here. Keep the `uid`,
because the console links to the dashboards by it (`src/lib/grafana.ts`).
