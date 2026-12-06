import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Activity, CalendarDays, HeartPulse, LockKeyhole, LogOut, Menu, ScrollText, Server, Star, X } from "lucide-react";
import { apiBaseUrl } from "../api/client";
import { adminHealth, listAcademicYears, listPendingUsers } from "../api/endpoints";
import { useAuth } from "../auth/AuthContext";
import { ACCENTS, ACCENT_KEYS, useAccent } from "../lib/accentContext";
import { fullName } from "../lib/format";
import { grafanaBaseUrl } from "../lib/grafana";
import { useInstitutionName, useIsSuperAdmin } from "../lib/queries";
import { InstitutionMark } from "./InstitutionMark";
import { navFor, navItemFor } from "./nav";

function initials(user: { firstName?: string; lastName?: string } | undefined): string {
  return [user?.firstName, user?.lastName].map((n) => n?.trim().charAt(0) ?? "").join("").toUpperCase() || "A";
}

function Sidebar({ pendingCount, onNavigate }: { pendingCount: number; onNavigate: () => void }) {
  const { session, signOut } = useAuth();
  const institutionName = useInstitutionName();
  const { isSuperAdmin } = useIsSuperAdmin();
  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `group flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors ${
      isActive ? "bg-brand-500 font-medium text-white shadow-[0_6px_18px_-6px_var(--accent-500)]" : "text-slate-200/85 hover:bg-white/10 hover:text-white"
    }`;

  return (
    <div className="flex h-full flex-col bg-gradient-to-b from-brand-950 via-brand-950 to-brand-900 text-slate-200">
      <div className="flex items-center gap-3 px-5 pt-5 pb-4">
        <InstitutionMark tileClassName="h-10 w-10 shrink-0 rounded-xl" iconClassName="h-6 w-6" />
        <div className="min-w-0 leading-tight">
          <p className="truncate font-semibold text-white" title={institutionName}>
            {institutionName}
          </p>
          <p className="text-xs text-slate-300/80">Admissions Admin</p>
        </div>
      </div>

      <div className="glass-dark mx-3 mb-2 flex items-center gap-3 rounded-2xl px-3 py-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/90 text-sm font-semibold text-brand-800" aria-hidden="true">
          {initials(session?.user)}
        </span>
        <div className="min-w-0 leading-tight">
          <p className="truncate text-sm font-medium text-white">{fullName(session?.user)}</p>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-amber-300">
            <Star className="h-3 w-3 fill-amber-300" aria-hidden="true" /> Administrator
          </p>
        </div>
      </div>

      {/* The top bar hides the accent dots on small screens; offer them in the drawer instead. */}
      <div className="flex items-center justify-between px-5 pt-1 pb-2 text-xs text-slate-400 sm:hidden">
        Accent
        <AccentPicker />
      </div>

      <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-3 [scrollbar-width:thin]" aria-label="Main">
        {navFor(isSuperAdmin).map((group) => (
          <div key={group.section}>
            <p className="px-3 pb-1.5 text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">{group.section}</p>
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <NavLink key={item.to} to={item.to} end={item.end} onClick={onNavigate} className={linkClass}>
                  {({ isActive }) => (
                    <>
                      <item.icon className={`h-[18px] w-[18px] shrink-0 ${isActive ? "text-white" : group.tint}`} aria-hidden="true" />
                      <span className="flex-1 truncate">{item.label}</span>
                      {item.to === "/approvals" && pendingCount > 0 && (
                        <span className="rounded-full bg-amber-400 px-1.5 text-xs font-semibold text-slate-900">
                          {pendingCount}
                          <span className="sr-only"> waiting</span>
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}

        <div>
          <p className="px-3 pb-1.5 text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">Account</p>
          <NavLink to="/account" onClick={onNavigate} className={linkClass}>
            {({ isActive }) => (
              <>
                <LockKeyhole className={`h-[18px] w-[18px] ${isActive ? "text-white" : "text-slate-300"}`} aria-hidden="true" />
                <span className="flex-1">My password</span>
              </>
            )}
          </NavLink>
          <button onClick={signOut} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-rose-300 hover:bg-white/10 hover:text-rose-200">
            <LogOut className="h-[18px] w-[18px]" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </nav>
    </div>
  );
}

function AccentPicker() {
  const { accent, setAccent } = useAccent();
  return (
    <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Accent colour">
      {ACCENT_KEYS.map((key) => (
        <button
          key={key}
          role="radio"
          aria-checked={accent === key}
          aria-label={ACCENTS[key].label}
          title={ACCENTS[key].label}
          onClick={() => setAccent(key)}
          className={`h-6 w-6 rounded-full ring-offset-2 ring-offset-transparent transition ${accent === key ? "ring-2 ring-slate-400" : "hover:scale-110"}`}
          style={{ background: `linear-gradient(135deg, ${ACCENTS[key].scale[400]}, ${ACCENTS[key].scale[700]})` }}
        />
      ))}
    </div>
  );
}

function TopBar({ onMenu }: { onMenu: () => void }) {
  const { pathname } = useLocation();
  const item = navItemFor(pathname) ?? (pathname === "/account" ? { label: "My password", description: "Change your own password" } : undefined);
  const years = useQuery({ queryKey: ["academic-years"], queryFn: listAcademicYears });
  const health = useQuery({ queryKey: ["health"], queryFn: adminHealth, refetchInterval: 60_000 });
  const current = years.data?.find((y) => y.current);
  const status = health.isLoading ? "checking" : health.data ? "up" : "down";

  return (
    <header className="sticky top-0 z-20 border-b border-white/60 bg-white/55 backdrop-blur-xl backdrop-saturate-150">
      <div className="flex items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <button onClick={onMenu} className="rounded-lg p-2 text-slate-600 hover:bg-white/80 lg:hidden" aria-label="Open menu">
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg leading-tight font-semibold text-slate-900">{item?.label ?? "Admissions Admin"}</p>
          {item?.description && <p className="hidden truncate text-xs text-slate-500 sm:block">{item.description}</p>}
        </div>
        <Link
          to="/calendar"
          className="hidden items-center gap-2 rounded-xl border border-white/80 bg-white/60 px-3 py-1.5 text-sm text-slate-700 hover:bg-white/90 sm:flex"
          title="Current academic year"
        >
          <CalendarDays className="h-4 w-4 text-brand-700" aria-hidden="true" />
          {current?.name ?? (years.isLoading ? "…" : "No current year")}
        </Link>
        <Link
          to="/health"
          className="flex items-center gap-2 rounded-xl border border-white/80 bg-white/60 px-3 py-1.5 text-sm text-slate-700 hover:bg-white/90"
          title={status === "up" ? "API is answering" : status === "down" ? "API is not answering" : "Checking the API"}
        >
          <span
            className={`h-2 w-2 rounded-full ${status === "up" ? "bg-emerald-500 shadow-[0_0_0_3px_rgba(16,185,129,0.2)]" : status === "down" ? "bg-red-500" : "animate-pulse bg-slate-400"}`}
            aria-hidden="true"
          />
          <span className="hidden md:inline">{status === "up" ? "API online" : status === "down" ? "API offline" : "Checking"}</span>
          <span className="md:hidden sr-only">{status}</span>
        </Link>
        <div className="hidden sm:block">
          <AccentPicker />
        </div>
      </div>
    </header>
  );
}

function Footer() {
  const grafana = grafanaBaseUrl();
  const host = (() => {
    try {
      return new URL(apiBaseUrl()).host;
    } catch {
      return apiBaseUrl() || "no API configured";
    }
  })();
  const link = "flex items-center gap-1.5 text-slate-300 hover:text-white";
  return (
    <footer className="mt-auto bg-brand-950/95 px-4 py-3 text-xs text-slate-300 backdrop-blur sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 sm:justify-between">
        <p className="flex items-center gap-1.5">
          <Server className="h-3.5 w-3.5" aria-hidden="true" /> API: <code className="text-slate-200">{host}</code>
        </p>
        <nav className="flex flex-wrap items-center gap-x-5 gap-y-2" aria-label="Footer">
          <Link to="/health" className={link}>
            <HeartPulse className="h-3.5 w-3.5 text-rose-300" aria-hidden="true" /> Health
          </Link>
          <Link to="/monitoring" className={link}>
            <Activity className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" /> Monitoring
          </Link>
          {grafana && (
            <a href={grafana} target="_blank" rel="noreferrer" className={link}>
              <Activity className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" /> Grafana
            </a>
          )}
          <Link to="/audit" className={link}>
            <ScrollText className="h-3.5 w-3.5 text-violet-300" aria-hidden="true" /> Audit log
          </Link>
        </nav>
      </div>
    </footer>
  );
}

export function Layout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();
  const pending = useQuery({ queryKey: ["users", "pending"], queryFn: listPendingUsers });
  const pendingCount = pending.data?.length ?? 0;

  useEffect(() => setMenuOpen(false), [pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <div className="min-h-screen lg:flex">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2">
        Skip to content
      </a>

      <aside className="hidden lg:sticky lg:top-0 lg:block lg:h-screen lg:w-68 lg:shrink-0">
        <Sidebar pendingCount={pendingCount} onNavigate={() => {}} />
      </aside>

      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={() => setMenuOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] shadow-2xl">
            <Sidebar pendingCount={pendingCount} onNavigate={() => setMenuOpen(false)} />
            <button onClick={() => setMenuOpen(false)} className="absolute top-5 right-3 rounded-lg p-1.5 text-slate-300 hover:bg-white/10" aria-label="Close menu">
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <TopBar onMenu={() => setMenuOpen(true)} />
        <main id="main" className="w-full max-w-[1600px] flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
        <Footer />
      </div>
    </div>
  );
}
