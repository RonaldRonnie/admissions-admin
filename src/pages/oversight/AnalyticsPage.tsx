import { useMemo, useState, type ReactNode } from "react";
import { Activity, BookOpen, CalendarPlus, ChartColumn, CircleCheck, CircleX, FileText, GraduationCap, Inbox, Layers, Megaphone, School, UserCog, UserPlus, Users } from "lucide-react";
import { APPLICATION_STATUSES, APPLICATION_STATUS_LABELS, ROLE_LABELS, USER_ROLES } from "../../api/types";
import { ColumnChart, Meter, MultiLine, Panel, RankedBars, SegmentedBar, StatTile, TrendArea, Unavailable } from "../../components/charts";
import { PageHeader } from "../../components/ui";
import { byIntakeChannel, countBy, coverageStart, dayBuckets, formatCount, monthBuckets, percent, sampleNote, trimToCoverage } from "../../lib/analytics";
import { fullName, humanize, toDate } from "../../lib/format";
import {
  isUnavailable,
  useApplicationSample,
  useAuditSample,
  useCampuses,
  useEnrollmentStats,
  useIntakes,
  useStudentStats,
  useUsers,
} from "../../lib/queries";

const PERIODS = [
  { months: 6, label: "6 months" },
  { months: 12, label: "12 months" },
  { months: 24, label: "24 months" },
] as const;

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
        <p className="text-sm text-slate-500">{description}</p>
      </div>
      {children}
    </section>
  );
}

/** Admissions, people and administrator activity in depth, filterable by intake and campus. */
export function AnalyticsPage() {
  const [intakeId, setIntakeId] = useState("");
  const [campusId, setCampusId] = useState("");
  const [months, setMonths] = useState<number>(12);

  const apps = useApplicationSample();
  const intakes = useIntakes();
  const campuses = useCampuses();
  const users = useUsers();
  const students = useStudentStats();
  const enrollments = useEnrollmentStats();
  const audit = useAuditSample();

  const intakeName = useMemo(() => new Map((intakes.data ?? []).map((i) => [i.id, i.name || `${i.month} ${i.year}`])), [intakes.data]);

  const rows = useMemo(
    () =>
      (apps.data?.rows ?? []).filter(
        (a) => a.status !== "DRAFT" && (!intakeId || a.intakeId === intakeId) && (!campusId || a.campusId === campusId),
      ),
    [apps.data, intakeId, campusId],
  );

  // From the whole sample, not the filtered rows: the sample's reach doesn't change with a filter.
  const appsSince = useMemo(
    () => coverageStart((apps.data?.rows ?? []).map((a) => a.submittedAt ?? null), Boolean(apps.data && apps.data.rows.length < apps.data.total)),
    [apps.data],
  );
  const submitted = useMemo(() => trimToCoverage(monthBuckets(rows.map((a) => a.submittedAt ?? null), months), appsSince), [rows, months, appsSince]);
  const decisions = useMemo(() => {
    const accepted = trimToCoverage(monthBuckets(rows.filter((a) => a.status === "ACCEPTED").map((a) => a.decisionAt ?? null), months), appsSince);
    const rejected = trimToCoverage(monthBuckets(rows.filter((a) => a.status === "REJECTED").map((a) => a.decisionAt ?? null), months), appsSince);
    return accepted.map((b, i) => ({ month: b.label, accepted: b.value, rejected: rejected[i].value }));
  }, [rows, months, appsSince]);

  const accepted = rows.filter((a) => a.status === "ACCEPTED").length;
  const rejected = rows.filter((a) => a.status === "REJECTED").length;
  const inReview = rows.filter((a) => a.status === "SUBMITTED" || a.status === "UNDER_REVIEW").length;
  const pipeline = APPLICATION_STATUSES.filter((s) => s !== "DRAFT").map((s) => ({ label: APPLICATION_STATUS_LABELS[s], value: rows.filter((a) => a.status === s).length }));
  const studyMode = countBy(rows, (a) => a.studyMode, { top: 6 });
  const entryType = countBy(rows, (a) => a.entryType, { top: 6 });
  const level = countBy(rows, (a) => a.levelOfStudy, { top: 8 });
  const heardOfUs = countBy(rows, (a) => a.howDidYouKnow, { top: 8 });
  const intakeChannel = byIntakeChannel(rows);
  const programmes = countBy(rows, (a) => a.courseName, { top: 8 });
  const byIntake = countBy(rows, (a) => (a.intakeId ? (intakeName.get(a.intakeId) ?? "Unknown intake") : null), { top: 8 });

  const allUsers = useMemo(() => users.data ?? [], [users.data]);
  const newAccounts = useMemo(() => monthBuckets(allUsers.map((u) => u.createdAt ?? null), months), [allUsers, months]);
  const byRole = USER_ROLES.map((r) => ({ label: ROLE_LABELS[r], value: allUsers.filter((u) => u.role === r).length }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value);
  const signIns = useMemo(() => {
    const now = Date.now();
    const within = (days: number) => allUsers.filter((u) => (toDate(u.lastLogin)?.getTime() ?? 0) > now - days * 86_400_000).length;
    return { week: within(7), month: within(30), never: allUsers.filter((u) => !u.lastLogin).length };
  }, [allUsers]);

  const logs = useMemo(() => audit.data?.rows ?? [], [audit.data]);
  const perDay = useMemo(() => {
    const dates = logs.map((l) => l.timestamp);
    return trimToCoverage(dayBuckets(dates, 30), coverageStart(dates, Boolean(audit.data && audit.data.rows.length < audit.data.total)));
  }, [logs, audit.data]);
  const byAction = countBy(logs, (l) => humanize(l.action), { top: 8 });
  const byAdmin = countBy(logs, (l) => (l.performedBy ? fullName(l.performedBy) : null), { top: 6, emptyLabel: "System" });

  const appsOff = isUnavailable(apps.error);
  const sampleFoot = apps.data && sampleNote(apps.data.rows.length, apps.data.total, "applications");
  const filtered = Boolean(intakeId || campusId);

  return (
    <>
      <PageHeader
        title="Analytics"
        description="Trends and breakdowns across admissions, accounts and administrator activity. Every chart can switch to a table."
      />

      <div className="card mb-6 flex flex-wrap items-center gap-3 p-3">
        <select className="input w-auto" aria-label="Intake" value={intakeId} onChange={(e) => setIntakeId(e.target.value)}>
          <option value="">All intakes</option>
          {(intakes.data ?? []).map((i) => (
            <option key={i.id} value={i.id}>
              {intakeName.get(i.id)}
            </option>
          ))}
        </select>
        <select className="input w-auto" aria-label="Campus" value={campusId} onChange={(e) => setCampusId(e.target.value)}>
          <option value="">All campuses</option>
          {(campuses.data ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <div className="flex rounded-xl border border-white/80 bg-white/50 p-0.5" role="radiogroup" aria-label="Period">
          {PERIODS.map((p) => (
            <button
              key={p.months}
              role="radio"
              aria-checked={months === p.months}
              onClick={() => setMonths(p.months)}
              className={`rounded-lg px-3 py-1.5 text-sm ${months === p.months ? "bg-brand-700 font-medium text-white shadow-sm" : "text-slate-600 hover:bg-white/80"}`}
            >
              {p.label}
            </button>
          ))}
        </div>
        {filtered && (
          <button
            onClick={() => {
              setIntakeId("");
              setCampusId("");
            }}
            className="text-sm text-brand-700 hover:underline"
          >
            Clear filters
          </button>
        )}
        <p className="ml-auto text-xs text-slate-500">Intake and campus filters apply to the admissions charts.</p>
      </div>

      <div className="space-y-10">
        <Section title="Admissions" description="Applications by stage, programme and channel, drafts excluded.">
          {appsOff ? (
            <Unavailable>This API doesn't offer the applications report to this account.</Unavailable>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatTile label={filtered ? "Applications (filtered)" : "Applications"} icon={FileText} loading={apps.isLoading} value={formatCount(rows.length)} hint={sampleFoot ? "in the sample" : undefined} />
                <StatTile label="In review" icon={Layers} loading={apps.isLoading} value={formatCount(inReview)} hint="submitted or under review" tone={inReview ? "warn" : "default"} />
                <StatTile label="Accepted" icon={CircleCheck} loading={apps.isLoading} value={formatCount(accepted)} hint={`${formatCount(rejected)} rejected`} />
                <StatTile
                  label="Acceptance rate"
                  icon={GraduationCap}
                  loading={apps.isLoading}
                  value={accepted + rejected ? `${percent(accepted, accepted + rejected)}%` : "—"}
                  hint="of decided applications"
                />
              </div>

              <div className="grid gap-6 xl:grid-cols-2">
                <Panel title="Applications submitted" subtitle={`Per month, last ${months} months; the current month is to date`} icon={ChartColumn} loading={apps.isLoading} error={apps.error} onRetry={() => apps.refetch()} table={submitted} footnote={sampleFoot}>
                  <TrendArea data={submitted} name="Applications submitted" />
                </Panel>
                <Panel
                  title="Decisions"
                  subtitle={`Accepted and rejected per month, by decision date`}
                  icon={CircleX}
                  loading={apps.isLoading}
                  error={apps.error}
                  table={decisions.flatMap((d) => [
                    { label: `${d.month} · accepted`, value: d.accepted },
                    { label: `${d.month} · rejected`, value: d.rejected },
                  ])}
                  footnote={sampleFoot}
                >
                  <MultiLine
                    data={decisions}
                    xKey="month"
                    series={[
                      { key: "accepted", name: "Accepted" },
                      { key: "rejected", name: "Rejected" },
                    ]}
                    height={212}
                  />
                </Panel>
              </div>

              <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
                <Panel title="Pipeline" subtitle="Applications at each stage" icon={Layers} loading={apps.isLoading} error={apps.error} table={pipeline}>
                  <RankedBars rows={pipeline} empty="No applications match." />
                </Panel>
                <Panel title="Top programmes" icon={BookOpen} loading={apps.isLoading} error={apps.error} table={programmes}>
                  <RankedBars rows={programmes} empty="No applications match." />
                </Panel>
                <Panel
                  title="How applications came in"
                  subtitle="Online, or entered by the admissions office for a walk-in or paper applicant"
                  icon={Inbox}
                  loading={apps.isLoading}
                  error={apps.error}
                  table={intakeChannel}
                >
                  <SegmentedBar parts={intakeChannel} height={28} empty="No applications match." />
                </Panel>
                <Panel title="How applicants heard of us" icon={Megaphone} loading={apps.isLoading} error={apps.error} table={heardOfUs}>
                  <RankedBars rows={heardOfUs} empty="No applications match." />
                </Panel>
                <Panel
                  title="Study mode and entry type"
                  subtitle="Entry type comes from the programme since December 2026 (HECA, Undergraduate, Postgraduate or MATURE Entry)"
                  icon={School}
                  loading={apps.isLoading}
                  error={apps.error}
                  table={[...studyMode.map((r) => ({ ...r, label: `Study mode · ${r.label}` })), ...entryType.map((r) => ({ ...r, label: `Entry type · ${r.label}` }))]}
                >
                  <p className="mb-2 text-xs font-medium text-slate-500">Study mode</p>
                  <SegmentedBar parts={studyMode} height={28} empty="No applications match." />
                  <p className="mt-5 mb-2 text-xs font-medium text-slate-500">Entry type</p>
                  <SegmentedBar parts={entryType} height={28} empty="No applications match." />
                </Panel>
                <Panel
                  title="Level of study"
                  subtitle="The programme's type (Bachelor, Diploma…) since December 2026; older applications show what the applicant picked"
                  icon={GraduationCap}
                  loading={apps.isLoading}
                  error={apps.error}
                  table={level}
                >
                  <RankedBars rows={level} empty="No applications match." />
                </Panel>
                <Panel title="By intake" icon={CalendarPlus} loading={apps.isLoading} error={apps.error} table={byIntake}>
                  <RankedBars rows={byIntake} empty="No applications match." />
                </Panel>
              </div>
            </>
          )}
        </Section>

        <Section title="People" description="Accounts, students on the register and course enrollments.">
          <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
            <Panel
              className="xl:col-span-2"
              title="New accounts"
              subtitle={`Accounts created per month, last ${months} months`}
              icon={UserPlus}
              loading={users.isLoading}
              error={users.error}
              onRetry={() => users.refetch()}
              table={newAccounts}
            >
              <ColumnChart data={newAccounts} name="New accounts" />
            </Panel>
            <Panel
              title="Accounts by role"
              icon={Users}
              loading={users.isLoading}
              error={users.error}
              table={byRole}
            >
              <RankedBars rows={byRole} empty="No accounts yet." />
            </Panel>
            <Panel
              title="Sign-in recency"
              subtitle="Accounts by when they last signed in"
              icon={UserCog}
              loading={users.isLoading}
              error={users.error}
              table={[
                { label: "Last 7 days", value: signIns.week },
                { label: "Last 30 days", value: signIns.month },
                { label: "Never", value: signIns.never },
              ]}
            >
              <div className="space-y-3">
                <Meter label="Signed in, last 7 days" value={signIns.week} whole={allUsers.length} />
                <Meter label="Signed in, last 30 days" value={signIns.month} whole={allUsers.length} />
                <Meter label="Never signed in" value={signIns.never} whole={allUsers.length} />
                <p className="pt-1 text-xs text-slate-500">Out of {formatCount(allUsers.length)} accounts. Long-idle staff accounts are worth reviewing.</p>
              </div>
            </Panel>
            <Panel title="Students" subtitle="By academic status" icon={GraduationCap} loading={students.isLoading} error={isUnavailable(students.error) ? undefined : students.error}>
              {students.data ? (
                <div className="space-y-3">
                  <Meter label="Active" value={students.data.active} whole={students.data.total} />
                  <Meter label="Graduated" value={students.data.graduated} whole={students.data.total} />
                  <Meter label="Withdrawn" value={students.data.withdrawn} whole={students.data.total} />
                  <Meter label="Suspended" value={students.data.suspended} whole={students.data.total} />
                  <p className="pt-1 text-xs text-slate-500">{formatCount(students.data.total)} students on the register.</p>
                </div>
              ) : (
                <Unavailable>Student statistics aren't available to this account.</Unavailable>
              )}
            </Panel>
            <Panel title="Enrollments" subtitle="Course enrollments by status" icon={BookOpen} loading={enrollments.isLoading} error={isUnavailable(enrollments.error) ? undefined : enrollments.error}>
              {enrollments.data ? (
                <div className="space-y-3">
                  <Meter label="Active" value={enrollments.data.active} whole={enrollments.data.total} />
                  <Meter label="Pending" value={enrollments.data.pending} whole={enrollments.data.total} />
                  <Meter label="Completed" value={enrollments.data.completed} whole={enrollments.data.total} />
                  <Meter label="Withdrawn" value={enrollments.data.withdrawn} whole={enrollments.data.total} />
                  <p className="pt-1 text-xs text-slate-500">{formatCount(enrollments.data.total)} enrollments in all.</p>
                </div>
              ) : (
                <Unavailable>Enrollment statistics aren't available to this account.</Unavailable>
              )}
            </Panel>
          </div>
        </Section>

        <Section title="Administrator activity" description="What the audit log recorded: account approvals, access changes, password resets and more.">
          <div className="grid gap-6 lg:grid-cols-2 xl:grid-cols-3">
            <Panel
              className="lg:col-span-2 xl:col-span-3"
              title="Actions per day"
              subtitle="Last 30 days"
              icon={Activity}
              loading={audit.isLoading}
              error={audit.error}
              onRetry={() => audit.refetch()}
              table={perDay}
              footnote={audit.data && sampleNote(audit.data.rows.length, audit.data.total, "audit entries")}
            >
              <ColumnChart data={perDay} name="Actions" />
            </Panel>
            <Panel title="By action" icon={Layers} loading={audit.isLoading} error={audit.error} table={byAction} className="xl:col-span-2">
              <RankedBars rows={byAction} empty="No activity recorded yet." />
            </Panel>
            <Panel title="Most active administrators" icon={UserCog} loading={audit.isLoading} error={audit.error} table={byAdmin}>
              <RankedBars rows={byAdmin} empty="No activity recorded yet." />
            </Panel>
          </div>
        </Section>
      </div>
    </>
  );
}
