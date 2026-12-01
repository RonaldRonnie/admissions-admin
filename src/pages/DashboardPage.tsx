import { useMemo, type ComponentType } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowRight,
  BookOpen,
  Building,
  ChartColumn,
  CircleCheck,
  CircleX,
  ClipboardCheck,
  DoorOpen,
  FileText,
  Gauge,
  GraduationCap,
  Hourglass,
  Landmark,
  Layers,
  MapPin,
  ScrollText,
  Server,
  UserCheck,
  UserPlus,
  Users,
  type LucideProps,
} from "lucide-react";
import { databaseHealth } from "../api/endpoints";
import { APPLICATION_STATUSES, APPLICATION_STATUS_LABELS, ROLE_LABELS, USER_ROLES, type AccountStatus } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { ColumnChart, Panel, RankedBars, SegmentedBar, StatTile, STATUS_COLORS, TrendArea, Unavailable } from "../components/charts";
import { countBy, coverageStart, dayBuckets, formatCount, monthBuckets, sampleNote, trimToCoverage, windowChange } from "../lib/analytics";
import { formatDateTime, fullName, humanize } from "../lib/format";
import {
  isUnavailable,
  useAcademicYears,
  useAdmissionsAnalytics,
  useAdmissionsStats,
  useApplicationSample,
  useAuditSample,
  useCampuses,
  useClassrooms,
  useCourses,
  useCourseUnits,
  useDepartments,
  useHealth,
  useIntakes,
  useSchools,
  useStudentStats,
  useUsers,
} from "../lib/queries";

const ACCOUNT_STATUS_ORDER: { status: AccountStatus; label: string; color: string }[] = [
  { status: "APPROVED", label: "Active", color: STATUS_COLORS.good },
  { status: "PENDING", label: "Pending", color: STATUS_COLORS.warning },
  { status: "SUSPENDED", label: "Suspended", color: STATUS_COLORS.critical },
  { status: "DISABLED", label: "Disabled", color: STATUS_COLORS.neutral },
];

function greeting(now = new Date()) {
  const h = now.getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export function DashboardPage() {
  const { session } = useAuth();
  const health = useHealth();
  const db = useQuery({ queryKey: ["health", "db"], queryFn: databaseHealth, refetchInterval: 60_000, retry: false });
  const users = useUsers();
  const campuses = useCampuses();
  const intakes = useIntakes();
  const years = useAcademicYears();
  const stats = useAdmissionsStats();
  const analytics = useAdmissionsAnalytics();
  const apps = useApplicationSample();
  const students = useStudentStats();
  const audit = useAuditSample();
  const schools = useSchools();
  const departments = useDepartments();
  const courses = useCourses();
  const units = useCourseUnits();
  const rooms = useClassrooms();

  const appRows = useMemo(() => apps.data?.rows ?? [], [apps.data]);
  // Charts drawn from a sample start where the sample does, so older periods don't read as zero.
  const submitted = useMemo(() => {
    const dates = appRows.map((a) => a.submittedAt ?? null);
    const since = coverageStart(dates, Boolean(apps.data && apps.data.rows.length < apps.data.total));
    return { byMonth: trimToCoverage(monthBuckets(dates, 12), since), change: windowChange(dates, 30, new Date(), since) };
  }, [appRows, apps.data]);
  const accounts = useMemo(() => {
    const dates = (users.data ?? []).map((u) => u.createdAt ?? null);
    return { byMonth: monthBuckets(dates, 12), change: windowChange(dates, 30) };
  }, [users.data]);
  const activity = useMemo(() => {
    const dates = (audit.data?.rows ?? []).map((l) => l.timestamp);
    const since = coverageStart(dates, Boolean(audit.data && audit.data.rows.length < audit.data.total));
    return { byDay: trimToCoverage(dayBuckets(dates, 14), since), week: windowChange(dates, 7, new Date(), since) };
  }, [audit.data]);
  const submittedByMonth = submitted.byMonth;
  const activityByDay = activity.byDay;

  const allUsers = users.data ?? [];
  const pendingAccounts = allUsers.filter((u) => u.accountStatus === "PENDING").length;
  const awaitingReview = stats.data ? stats.data.pendingReview + stats.data.underReview : undefined;
  const decided = stats.data ? stats.data.approved + stats.data.rejected : 0;
  const currentYear = years.data?.find((y) => y.current);

  const pipeline = APPLICATION_STATUSES.filter((s) => s !== "DRAFT").map((s) => ({ label: APPLICATION_STATUS_LABELS[s], value: analytics.data?.byStatus[s] ?? 0 }));
  const topCourses = countBy(
    appRows.filter((a) => a.status !== "DRAFT"),
    (a) => a.courseName,
    { top: 6 },
  );
  const campusName = new Map((campuses.data ?? []).map((c) => [c.id, c.name]));
  const byCampus = countBy(
    appRows.filter((a) => a.status !== "DRAFT"),
    (a) => (a.campusId ? (campusName.get(a.campusId) ?? "Unknown campus") : null),
    { top: 6 },
  );
  const accountStatus = ACCOUNT_STATUS_ORDER.map((s) => ({ label: s.label, value: allUsers.filter((u) => u.accountStatus === s.status).length }));
  const byRole = USER_ROLES.map((r) => ({ label: ROLE_LABELS[r], value: allUsers.filter((u) => u.role === r).length }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value);

  const admissionsOff = isUnavailable(stats.error) || isUnavailable(analytics.error);
  const sampleFoot = apps.data && sampleNote(apps.data.rows.length, apps.data.total, "applications");

  return (
    <div className="space-y-6">
      {/* Welcome banner */}
      <section className="card relative overflow-hidden p-6">
        <div className="pointer-events-none absolute -top-24 -right-16 h-64 w-64 rounded-full bg-brand-300/30 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-28 left-1/3 h-56 w-56 rounded-full bg-indigo-300/25 blur-3xl" aria-hidden="true" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm text-slate-500">
              {new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
              {currentYear && <> · Academic year {currentYear.name}</>}
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              {greeting()}, {session?.user.firstName ?? "admin"}
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-600">
              {awaitingReview !== undefined && (
                <>
                  <strong className="font-semibold text-slate-800">{formatCount(awaitingReview)}</strong> application{awaitingReview === 1 ? " is" : "s are"} waiting for
                  review
                </>
              )}
              {awaitingReview !== undefined && users.data && " and "}
              {users.data && (
                <>
                  <strong className="font-semibold text-slate-800">{pendingAccounts}</strong> staff account{pendingAccounts === 1 ? "" : "s"} need{pendingAccounts === 1 ? "s" : ""}{" "}
                  approval
                </>
              )}
              {(awaitingReview !== undefined || users.data) && "."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <QuickLink to="/approvals" icon={UserCheck} label="Review approvals" primary />
            <QuickLink to="/users" icon={UserPlus} label="Manage users" />
            <QuickLink to="/analytics" icon={ChartColumn} label="Analytics" />
          </div>
        </div>
      </section>

      {/* KPI row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Applications"
          icon={FileText}
          loading={stats.isLoading}
          value={stats.data ? formatCount(stats.data.totalApplications) : "—"}
          trend={apps.data ? submittedByMonth.map((b) => b.value) : undefined}
          delta={submitted.change?.delta}
          hint={stats.error ? "Not available" : submitted.change ? "submitted, last 30 days vs prior 30" : "excluding drafts"}
          to="/analytics"
        />
        <StatTile
          label="Awaiting review"
          icon={Hourglass}
          loading={stats.isLoading}
          value={awaitingReview !== undefined ? formatCount(awaitingReview) : "—"}
          hint={stats.data ? `${stats.data.approvedToday} accepted · ${stats.data.rejectedToday} rejected today` : "Not available"}
          tone={awaitingReview ? "warn" : "default"}
          to="/analytics"
        />
        <StatTile
          label="Acceptance rate"
          icon={ClipboardCheck}
          loading={analytics.isLoading}
          value={analytics.data ? `${analytics.data.conversionRatePercent.toFixed(1)}%` : "—"}
          hint={stats.data ? `${formatCount(stats.data.approved)} accepted of ${formatCount(decided)} decided` : "Not available"}
          to="/analytics"
        />
        <StatTile
          label="Active students"
          icon={GraduationCap}
          loading={students.isLoading}
          value={students.data ? formatCount(students.data.active) : "—"}
          hint={students.data ? `of ${formatCount(students.data.total)} on the register` : "Not available"}
          to="/analytics"
        />
        <StatTile
          label="User accounts"
          icon={Users}
          loading={users.isLoading}
          value={users.data ? formatCount(allUsers.length) : "—"}
          trend={users.data ? accounts.byMonth.map((b) => b.value) : undefined}
          delta={accounts.change?.delta}
          hint={accounts.change ? `${accounts.change.current} new in 30 days, vs prior 30` : undefined}
          to="/users"
        />
        <StatTile
          label="Pending approvals"
          icon={UserCheck}
          loading={users.isLoading}
          value={users.data ? formatCount(pendingAccounts) : "—"}
          hint={pendingAccounts ? "self-registered staff waiting" : "nobody waiting"}
          tone={pendingAccounts ? "warn" : "default"}
          to="/approvals"
        />
        <StatTile
          label="Active campuses · intakes"
          icon={MapPin}
          loading={campuses.isLoading || intakes.isLoading}
          value={
            <>
              {campuses.data ? campuses.data.filter((c) => c.active).length : "—"}
              <span className="text-slate-300"> · </span>
              {intakes.data ? intakes.data.filter((i) => i.active).length : "—"}
            </>
          }
          hint={campuses.data && intakes.data ? `${campuses.data.length} campuses, ${intakes.data.length} intakes in all` : undefined}
          to="/intakes"
        />
        <StatTile
          label="Admin actions, 7 days"
          icon={ScrollText}
          loading={audit.isLoading}
          value={activity.week ? formatCount(activity.week.current) : "—"}
          trend={audit.data ? activityByDay.map((b) => b.value) : undefined}
          delta={activity.week?.delta}
          hint={activity.week ? "vs the week before" : audit.data ? "more than the sample covers" : undefined}
          to="/audit"
        />
      </div>

      {/* Applications */}
      {admissionsOff ? (
        <Panel title="Admissions" icon={FileText}>
          <Unavailable>This API doesn't offer the admissions statistics to this account, so the application charts are hidden.</Unavailable>
        </Panel>
      ) : (
        <div className="grid gap-6 xl:grid-cols-3">
          <Panel
            className="xl:col-span-2"
            title="Applications submitted"
            subtitle="Per month, last 12 months; the current month is to date"
            icon={ChartColumn}
            loading={apps.isLoading}
            error={apps.error}
            onRetry={() => apps.refetch()}
            table={submittedByMonth.map((b) => ({ label: b.label, value: b.value }))}
            footnote={sampleFoot}
          >
            <TrendArea data={submittedByMonth} name="Applications submitted" height={260} />
          </Panel>
          <Panel
            title="Application pipeline"
            subtitle="Every application by stage, drafts excluded"
            icon={Layers}
            loading={analytics.isLoading}
            error={analytics.error}
            onRetry={() => analytics.refetch()}
            table={pipeline}
          >
            <RankedBars rows={pipeline} empty="No applications yet." />
          </Panel>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
        {!admissionsOff && (
          <>
            <Panel title="Most requested programmes" subtitle="Applications by course" icon={BookOpen} loading={apps.isLoading} error={apps.error} table={topCourses} footnote={sampleFoot}>
              <RankedBars rows={topCourses} empty="No applications yet." />
            </Panel>
            <Panel title="Applications by campus" icon={MapPin} loading={apps.isLoading} error={apps.error} table={byCampus} footnote={sampleFoot}>
              <RankedBars rows={byCampus} empty="No applications yet." />
            </Panel>
          </>
        )}
        <Panel title="User accounts" subtitle="By status, then by role" icon={Users} loading={users.isLoading} error={users.error} onRetry={() => users.refetch()} table={[...accountStatus, ...byRole]}>
          <SegmentedBar parts={accountStatus} colors={ACCOUNT_STATUS_ORDER.map((s) => s.color)} height={28} empty="No accounts yet." />
          <div className="mt-5">
            <RankedBars rows={byRole} empty="No accounts yet." />
          </div>
        </Panel>
      </div>

      {/* Activity and status */}
      <div className="grid gap-6 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title="Administrator activity"
          subtitle="Audit-logged actions per day, last 14 days"
          icon={Activity}
          loading={audit.isLoading}
          error={audit.error}
          onRetry={() => audit.refetch()}
          table={activityByDay.map((b) => ({ label: b.label, value: b.value }))}
          actions={
            <Link to="/audit" className="rounded-lg px-2 py-1 text-xs font-medium text-brand-700 hover:bg-white/70">
              Audit log →
            </Link>
          }
        >
          <ColumnChart data={activityByDay} name="Actions" height={240} />
        </Panel>

        <Panel
          title="System status"
          icon={Gauge}
          actions={
            <Link to="/monitoring" className="rounded-lg px-2 py-1 text-xs font-medium text-brand-700 hover:bg-white/70">
              Monitoring →
            </Link>
          }
        >
          <ul className="space-y-3 text-sm">
            <StatusRow icon={Server} label="API server" state={health.isLoading ? "loading" : health.data ? "ok" : "down"} detail={health.data?.message ?? (health.error ? "Not answering" : "")} />
            <StatusRow
              icon={Activity}
              label="Database"
              state={db.isLoading ? "loading" : db.data?.status === "UP" ? "ok" : "down"}
              detail={db.data ? String(db.data.details.database ?? "PostgreSQL") : db.error ? "Not answering" : ""}
            />
            <StatusRow
              icon={GraduationCap}
              label="Academic calendar"
              state={years.isLoading ? "loading" : currentYear ? "ok" : "warn"}
              detail={currentYear ? `Current year ${currentYear.name}` : "No current academic year set"}
            />
            <StatusRow
              icon={UserCheck}
              label="Administrators"
              state={users.isLoading ? "loading" : allUsers.filter((u) => u.role === "ADMIN" && u.enabled).length >= 2 ? "ok" : "warn"}
              detail={`${allUsers.filter((u) => u.role === "ADMIN" && u.enabled).length} enabled`}
            />
          </ul>
        </Panel>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel
          className="xl:col-span-2"
          title="Recent activity"
          icon={ScrollText}
          loading={audit.isLoading}
          error={audit.error}
          onRetry={() => audit.refetch()}
          actions={
            <Link to="/audit" className="rounded-lg px-2 py-1 text-xs font-medium text-brand-700 hover:bg-white/70">
              Full audit log →
            </Link>
          }
        >
          <ul className="-mx-2 divide-y divide-slate-200/60 text-sm">
            {(audit.data?.rows ?? []).slice(0, 8).map((log) => (
              <li key={log.id} className="flex flex-wrap items-baseline gap-x-2 rounded-lg px-2 py-2.5 hover:bg-white/50">
                <span className="font-medium text-slate-800">{humanize(log.action)}</span>
                {log.targetUser && <span className="text-slate-600">· {fullName(log.targetUser)}</span>}
                <span className="text-slate-500">by {fullName(log.performedBy)}</span>
                <span className="ml-auto text-xs text-slate-500">{formatDateTime(log.timestamp)}</span>
              </li>
            ))}
            {audit.data && audit.data.rows.length === 0 && <li className="px-2 py-6 text-center text-slate-500">No activity recorded yet.</li>}
          </ul>
        </Panel>

        <Panel title="Organisation at a glance" icon={Landmark}>
          <div className="grid grid-cols-2 gap-3">
            <Count to="/schools" icon={Landmark} label="Schools" value={schools.data?.length} />
            <Count to="/departments" icon={Building} label="Departments" value={departments.data?.length} />
            <Count to="/courses" icon={BookOpen} label="Courses" value={courses.data?.length} />
            <Count to="/course-units" icon={Layers} label="Course units" value={units.data?.length} />
            <Count to="/classrooms" icon={DoorOpen} label="Classrooms" value={rooms.data?.length} />
            <Count to="/campuses" icon={MapPin} label="Campuses" value={campuses.data?.length} />
          </div>
        </Panel>
      </div>
    </div>
  );
}

type Icon = ComponentType<LucideProps>;

function QuickLink({ to, icon: I, label, primary }: { to: string; icon: Icon; label: string; primary?: boolean }) {
  return (
    <Link
      to={to}
      className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium transition ${
        primary ? "bg-brand-700 text-white shadow-md shadow-brand-900/20 hover:bg-brand-600" : "border border-white/80 bg-white/70 text-slate-700 hover:bg-white"
      }`}
    >
      <I className="h-4 w-4" aria-hidden="true" />
      {label}
    </Link>
  );
}

function StatusRow({ icon: I, label, state, detail }: { icon: Icon; label: string; state: "ok" | "warn" | "down" | "loading"; detail?: string }) {
  const badge = {
    ok: { text: "Healthy", cls: "bg-emerald-50 text-emerald-800 ring-emerald-600/20", Mark: CircleCheck },
    warn: { text: "Check", cls: "bg-amber-50 text-amber-800 ring-amber-600/20", Mark: Hourglass },
    down: { text: "Down", cls: "bg-red-50 text-red-800 ring-red-600/20", Mark: CircleX },
    loading: { text: "Checking", cls: "bg-slate-100 text-slate-600 ring-slate-400/20", Mark: Hourglass },
  }[state];
  return (
    <li className="flex items-center gap-3">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/70 text-slate-600 ring-1 ring-slate-200/70">
        <I className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-slate-800">{label}</p>
        {detail && <p className="truncate text-xs text-slate-500">{detail}</p>}
      </div>
      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${badge.cls}`}>
        <badge.Mark className="h-3 w-3" aria-hidden="true" />
        {badge.text}
      </span>
    </li>
  );
}

function Count({ to, icon: I, label, value }: { to: string; icon: Icon; label: string; value: number | undefined }) {
  return (
    <Link to={to} className="group rounded-xl border border-white/70 bg-white/50 p-3 transition hover:bg-white/80">
      <div className="flex items-center justify-between">
        <I className="h-4 w-4 text-brand-700" aria-hidden="true" />
        <ArrowRight className="h-3.5 w-3.5 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-slate-500" aria-hidden="true" />
      </div>
      <p className="mt-2 text-xl font-semibold text-slate-900">{value === undefined ? "—" : formatCount(value)}</p>
      <p className="text-xs text-slate-500">{label}</p>
    </Link>
  );
}
