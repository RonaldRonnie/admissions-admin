# Admissions Admin

A web console for the system administrators of the
[Bugema University Admissions Core](https://github.com/bugemaUniversityMail/Admissions-Core) API.
It is a static site (React + TypeScript + Vite), built and published to GitHub Pages by
`.github/workflows/deploy.yml`. It holds no secrets: an administrator signs in with their own
account and the API decides what they may do.

## What it covers

| Area | What you can do | API |
|---|---|---|
| Dashboard | KPI tiles with trends (applications, awaiting review, acceptance rate, students, accounts, approvals, admin actions), applications per month, the application pipeline, top programmes and campuses, accounts by status and role, administrator activity, system status and the organisation at a glance | `/api/admissions-officer/dashboard/stats`, `…/analytics`, `…/applications/report`, `/api/students/statistics`, `/api/admin/users`, `/api/audit-logs` and the setup lists |
| Analytics | Admissions filtered by intake, campus and period (submissions, decisions, pipeline, programmes, how applications came in (online, walk-in or paper), how applicants heard of us, study mode, entry type, level); new accounts, students and enrollments; administrator activity by day, action and person. Every chart can switch to a table | as above, plus `/api/enrollments/statistics` |
| Monitoring | Live round-trip checks of the API and database from the browser (availability, median and p95), and the embedded Grafana dashboards when `VITE_GRAFANA_URL` is set | `/api/admin/health`, `/api/internal/health/database`, Grafana |
| System health | API and PostgreSQL status, catalog size, administrator count, current academic year; refreshes every 30 s | `/api/admin/health`, `/api/internal/health/database` |
| Users | Search and filter every account; create staff accounts; edit details and role; reset a password; suspend, disable, reactivate; export the filtered list as CSV. The super admin is marked, and only they may change their account | `/api/admin/users` |
| Pending approvals | Approve self-registered staff (optionally changing their role) or reject them | `/api/admin/users/pending`, `…/approve`, `…/reject` |
| Access | Per-user module and permission grants and role templates, with a live preview of the effective permissions and derived office roles before saving; bulk grants to many users at once. Admin modules are locked to ADMIN accounts and the student portal to STUDENT accounts, as the API enforces. The super admin (below) is marked, and what only they may change is locked for everyone else | `/api/admin/access-control/**` |
| Role templates | Create and edit reusable permission bundles, with inheritance. Templates that carry the super admin are the super admin's to change | `/api/admin/access-control/role-templates` |
| Institution | The super admin only (listed in the menu for them alone): the institution's name, short name, motto, theme colours and logo, which the main site, the application form and this console show. Contrast is checked as you type, with the API's rules; upload, replace or remove the logo (PNG, JPEG or WEBP, up to 1 MB); reset everything to the built-in look. Every change is audited | `/api/admin/institution`, `/api/admin/institution/logo` |
| Permission catalog | Browse every permission by module, group and sensitivity | `/api/admin/access-control/catalog` |
| Campuses, intakes | Create, edit, deactivate and reactivate | `/api/admin/campuses`, `/api/admin/intakes` |
| Schools, departments | Create, edit, delete; set the dean of a school and the head of a department (the Dean and Department modules' scope) | `/api/schools`, `/api/departments` |
| Courses, course units | Create, edit, delete; assign a unit's lecturer; mark which units of a course are electives | `/api/courses`, `/api/course-units` |
| Academic calendar | Academic years and their semesters; set the current year and semester | `/api/academic-years`, `/api/semesters` |
| Buildings & classrooms | Rooms by campus and building, for the timetable | `/api/classrooms` |
| Examinations | Schedule CATs, midterms, finals and practicals per course and term | `/api/setup/examinations` |
| Reference lists | The Setup module's pick-lists (banks, religions, sponsors, …) | `/api/setup/categories`, `/api/setup/lookups/{list}` |
| Setup reports | The nine Setup reports, with filters, search and CSV export | `/api/setup/reports/{report}` |
| Audit log | Every account and access change, and every change to the institution branding, filterable by action, exportable as CSV | `/api/audit-logs` |
| My password | Change your own password | `/api/auth/change-password` |

Trend and breakdown charts read the 500 most recently submitted applications and the newest 400
audit entries (the API pages at 100 and 200 rows). When there are more, each chart says how many it
covers. Headline counts come from the API's aggregate endpoints and always cover everything.

The accent colour (teal, violet or blue) is picked from the dots in the top bar and remembered per
browser. The institution's name and logo in the sidebar and on the sign-in page come from
`/api/public/institution`, as the super admin set them on the Institution page (here, or the main
site's Institution branding page: both edit the same settings); until then (or on an API without
that endpoint) the console shows "Bugema University" and a cap. The console keeps its own accent
colours; the theme colours are for the main site.

### The super admin

The super admin is an ADMIN account that also holds `admin:settings:manage`. Only they may change
the institution branding (the Institution page), grant or remove `admin:settings:manage` (directly, by role template or with
the whole System Administration module), change a template that carries it, or change the super
admin's access or account (details, role, password, suspension). The API refuses anyone else with
403 `SUPER_ADMIN_REQUIRED` and a message saying so, which the console shows. The Users, Access and
Role templates pages show the rule ahead of time:

- on the Users page the super admin is marked; a plain admin sees why their account can't be
  changed instead of Edit, Reset password, Suspend and Disable, and can't pick them for a bulk
  grant (the API refuses a bulk grant that touches them as a whole). The page reads the grants
  of the ADMIN accounts to know, as the user list doesn't say;

- a plain admin sees the super admin's Access page read-only, and `admin:settings:manage` and
  templates that carry it locked everywhere else; ticking the whole System Administration module
  leaves it out;
- a super admin can grant it on one person's Access page, but can't remove their own (another
  super admin can), so the last one can't lock everyone out;
- bulk grants never grant or remove it.

`scripts/create-superadmin.sh` in the API repository creates or repairs the super admin.

Only accounts the API treats as administrators can sign in: after the password check, the console
calls `/api/admin/health`, which answers only to admins, and refuses everyone else.

## Run it locally

```bash
npm install
cp .env.example .env.local      # points at http://localhost:8080/api by default
npm run dev                     # http://localhost:5173
```

The API's `dev` profile already allows `http://localhost:5173`, so no CORS change is needed
locally. You need an ADMIN account; see the API's `scripts/README.md` for creating the first one.

```bash
npm test          # unit tests (API client, CSV, form rules, effective-permission preview)
npm run build     # type-check and build into dist/
```

## Publish to GitHub Pages

1. Push this repository to GitHub.
2. **Settings → Pages → Build and deployment → Source: GitHub Actions.**
3. **Settings → Secrets and variables → Actions → Variables**: add `API_BASE_URL`, e.g.
   `https://your-api.onrender.com/api` (including `/api`, no trailing slash).
4. Push to `main`, or run the workflow by hand from the Actions tab.

The console appears at `https://<owner>.github.io/<repo>/`.

### Let the API accept the console

Browsers refuse cross-origin calls unless the API allows them. Add the Pages origin (scheme and
host only, no path, no trailing slash) to the API's `ALLOWED_ORIGINS` on Render, alongside the
main frontend, then redeploy the API:

```
ALLOWED_ORIGINS=https://your-frontend.example.org,https://<owner>.github.io
```

If sign-in says it "cannot reach the API", this is almost always the cause.

## Server monitoring with Grafana

`monitoring/` holds a Docker Compose stack with Prometheus, Grafana, a blackbox exporter for uptime
probes and a PostgreSQL exporter, with two provisioned dashboards: *System overview* (availability,
HTTP traffic, JVM, connection pool) and *Database*. See [monitoring/README.md](monitoring/README.md),
including setting `METRICS_SCRAPE_PASSWORD` so Prometheus can read the API's own metrics.

```bash
cd monitoring && cp .env.example .env && docker compose up -d     # Grafana on :3000
echo "VITE_GRAFANA_URL=http://localhost:3000" >> ../.env.local    # embed it in the console
```

## Security notes

- The session token is kept in `sessionStorage`: closing the tab signs you out, and nothing
  persists on a shared machine.
- The site sets `noindex` so search engines don't list it. Being public doesn't expose anything:
  every request still needs an admin's token, and the API enforces every rule itself.
- Account suspension and access changes take effect on the user's very next request; the API
  re-checks the account on each one.

## Project layout

```
src/
  api/          client (fetch + token refresh), endpoint functions, types mirrored from the Java DTOs
  auth/         sign-in/out and the admin-access check
  components/   layout, shared UI (table card, field-driven form modal), the grants editor and permission picker
  pages/        one file per screen; users/ holds the account forms and actions, org/ schools to the
                academic calendar, reference/ rooms, lists and exams, oversight/ analytics,
                monitoring, reports and health
  components/charts.tsx  the chart kit: glass panels with a table view, stat tiles, trend, column,
                ranked and segmented bars, meters (colours from the validated dataviz palette)
  lib/          formatting, CSV export, aggregation (analytics.ts), live probes, shared queries, the
                accent theme, and rules mirrored from the backend (validation, effective access)
monitoring/     Prometheus + Grafana stack and the provisioned dashboards
```

When the backend's DTOs change, update `src/api/types.ts` to match.
