import {
  Activity,
  BookOpen,
  Building,
  CalendarDays,
  CalendarPlus,
  ChartColumn,
  ClipboardList,
  DoorOpen,
  FileChartColumn,
  HeartPulse,
  KeyRound,
  Landmark,
  Layers,
  LayoutDashboard,
  ListChecks,
  MapPin,
  Palette,
  ScrollText,
  ShieldCheck,
  UserCheck,
  Users,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  to: string;
  label: string;
  /** Shown under the page title in the top bar. */
  description: string;
  icon: LucideIcon;
  end?: boolean;
  /** Listed only for the super admin (the page explains itself to anyone else who opens it). */
  superAdminOnly?: boolean;
}

export interface NavSection {
  section: string;
  /** Icon tint for the section, on the dark sidebar (a 300 step, legible on the 950 surface). */
  tint: string;
  items: NavItem[];
}

export const NAV: NavSection[] = [
  {
    section: "Overview",
    tint: "text-sky-300",
    items: [
      { to: "/", label: "Dashboard", description: "Analytics and overview of the admissions system", icon: LayoutDashboard, end: true },
      { to: "/analytics", label: "Analytics", description: "Applications, people and activity in depth", icon: ChartColumn },
      { to: "/monitoring", label: "Monitoring", description: "Live probes and Grafana dashboards", icon: Activity },
      { to: "/health", label: "System health", description: "API, database and setup checks", icon: HeartPulse },
    ],
  },
  {
    section: "People",
    tint: "text-amber-300",
    items: [
      { to: "/users", label: "Users", description: "Every account in the system", icon: Users },
      { to: "/approvals", label: "Pending approvals", description: "Self-registered staff waiting for an administrator", icon: UserCheck },
    ],
  },
  {
    section: "Access control",
    tint: "text-violet-300",
    items: [
      { to: "/access/templates", label: "Role templates", description: "Reusable permission bundles", icon: ShieldCheck },
      { to: "/access/catalog", label: "Permission catalog", description: "Every permission by module and group", icon: KeyRound },
    ],
  },
  {
    section: "Organisation",
    tint: "text-emerald-300",
    items: [
      { to: "/schools", label: "Schools", description: "Schools and their deans", icon: Landmark },
      { to: "/departments", label: "Departments", description: "Departments and their heads", icon: Building },
      { to: "/courses", label: "Courses", description: "Programmes the university offers", icon: BookOpen },
      { to: "/course-units", label: "Course units", description: "Units, lecturers and electives", icon: Layers },
    ],
  },
  {
    section: "Setup",
    tint: "text-cyan-300",
    items: [
      { to: "/calendar", label: "Academic calendar", description: "Academic years and semesters", icon: CalendarDays },
      { to: "/campuses", label: "Campuses", description: "Campuses and their schedules", icon: MapPin },
      { to: "/classrooms", label: "Buildings & classrooms", description: "Rooms for the timetable", icon: DoorOpen },
      { to: "/intakes", label: "Intakes", description: "Admission intakes and deadlines", icon: CalendarPlus },
      { to: "/examinations", label: "Examinations", description: "CATs, midterms, finals and practicals", icon: ClipboardList },
      { to: "/lookups", label: "Reference lists", description: "The Setup module's pick-lists", icon: ListChecks },
    ],
  },
  {
    section: "Oversight",
    tint: "text-rose-300",
    items: [
      { to: "/reports", label: "Setup reports", description: "Read-only views with CSV export", icon: FileChartColumn },
      { to: "/audit", label: "Audit log", description: "Every account and access change", icon: ScrollText },
    ],
  },
  {
    section: "Settings",
    tint: "text-fuchsia-300",
    items: [
      {
        to: "/settings/institution",
        label: "Institution",
        description: "Name, motto, colours and logo on every site",
        icon: Palette,
        superAdminOnly: true,
      },
    ],
  },
];

/** The menu as this admin sees it: super-admin-only entries, and sections left empty, dropped. */
export function navFor(isSuperAdmin: boolean): NavSection[] {
  return NAV.map((s) => ({ ...s, items: s.items.filter((i) => isSuperAdmin || !i.superAdminOnly) })).filter((s) => s.items.length > 0);
}

const ALL = NAV.flatMap((s) => s.items);

/** The nav entry a path belongs to: exact match first, then the longest matching prefix. */
export function navItemFor(pathname: string): NavItem | undefined {
  const exact = ALL.find((i) => i.to === pathname);
  if (exact) return exact;
  return ALL.filter((i) => i.to !== "/" && pathname.startsWith(`${i.to}/`)).sort((a, b) => b.to.length - a.to.length)[0];
}
