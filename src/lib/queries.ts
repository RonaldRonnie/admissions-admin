import { useQueries, useQuery } from "@tanstack/react-query";
import { ApiError } from "../api/client";
import {
  adminHealth,
  getAdmissionsAnalytics,
  getAdmissionsStats,
  getEnrollmentStatistics,
  getInstitution,
  getStudentStatistics,
  getUserGrants,
  listAcademicYears,
  listCampuses,
  listClassrooms,
  listCourses,
  listCourseUnits,
  listDepartments,
  listIntakes,
  listSchools,
  listUsers,
  sampleApplications,
  sampleAuditLogs,
} from "../api/endpoints";
import { useAuth } from "../auth/AuthContext";
import type { User } from "../api/types";
import { isSuperAdmin, superAdminIds } from "./access";

// Shared queries for the dashboard and analytics pages. The keys match the list pages', so
// opening Users or Campuses after the dashboard reuses what it already loaded.

/** Aggregates change slowly; a few minutes between refetches is plenty for an overview. */
const SLOW = { staleTime: 120_000 } as const;

export const useHealth = () => useQuery({ queryKey: ["health"], queryFn: adminHealth, refetchInterval: 60_000 });
export const useUsers = () => useQuery({ queryKey: ["users", "all"], queryFn: listUsers });
export const useCampuses = () => useQuery({ queryKey: ["campuses"], queryFn: listCampuses });
export const useIntakes = () => useQuery({ queryKey: ["intakes"], queryFn: listIntakes });
export const useAcademicYears = () => useQuery({ queryKey: ["academic-years"], queryFn: listAcademicYears });
export const useSchools = () => useQuery({ queryKey: ["schools"], queryFn: listSchools });
export const useDepartments = () => useQuery({ queryKey: ["departments"], queryFn: listDepartments });
export const useCourses = () => useQuery({ queryKey: ["courses"], queryFn: listCourses });
export const useCourseUnits = () => useQuery({ queryKey: ["course-units"], queryFn: listCourseUnits });
export const useClassrooms = () => useQuery({ queryKey: ["classrooms"], queryFn: listClassrooms });

export const useAdmissionsStats = () => useQuery({ queryKey: ["admissions", "stats"], queryFn: getAdmissionsStats, ...SLOW });
export const useAdmissionsAnalytics = () => useQuery({ queryKey: ["admissions", "analytics"], queryFn: getAdmissionsAnalytics, ...SLOW });
/** The 500 most recently submitted applications: enough for trends and breakdowns. */
export const useApplicationSample = () => useQuery({ queryKey: ["admissions", "sample"], queryFn: sampleApplications, ...SLOW });
export const useStudentStats = () => useQuery({ queryKey: ["students", "statistics"], queryFn: getStudentStatistics, ...SLOW });
export const useEnrollmentStats = () => useQuery({ queryKey: ["enrollments", "statistics"], queryFn: getEnrollmentStatistics, ...SLOW });
/** The newest 400 audit entries, for activity charts. */
export const useAuditSample = () => useQuery({ queryKey: ["audit", "sample"], queryFn: sampleAuditLogs, ...SLOW });

/**
 * The institution's name and logo, as the super admin set them (null until then). Public, so the
 * sign-in page shows them too. An API from before the branding feature answers 404: callers fall
 * back to the built-in name.
 */
export const useInstitution = () =>
  useQuery({ queryKey: ["institution"], queryFn: getInstitution, staleTime: 300_000, retry: false });

/** The name the main site shows when the super admin hasn't saved one (its DEFAULT_BRANDING). */
export const DEFAULT_INSTITUTION_NAME = "Bugema University";

export function useInstitutionName(): string {
  return useInstitution().data?.name ?? DEFAULT_INSTITUTION_NAME;
}

/**
 * Whether the signed-in admin is the super admin, read from their own grants (the same rule the
 * API applies). Used to show what only the super admin may change; the API enforces it either way.
 */
export function useIsSuperAdmin(): { isSuperAdmin: boolean; isLoading: boolean } {
  const { session } = useAuth();
  const id = session?.user.id ?? "";
  const grants = useQuery({ queryKey: ["grants", id], queryFn: () => getUserGrants(id), enabled: Boolean(id) });
  return {
    isSuperAdmin: isSuperAdmin(grants.data?.effectivePermissionKeys ?? [], session?.user.role),
    isLoading: grants.isLoading,
  };
}

/** A 403/404 means this API build or account doesn't offer the data, not that it's broken. */
export function isUnavailable(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 403 || error.status === 404);
}

/**
 * Which of these accounts are the super admin. The user list doesn't say, so this reads the grants
 * of the ADMIN accounts only (the only ones that can be), under the same keys the Access page uses.
 */
export function useSuperAdminIds(users: User[] | undefined): Set<string> {
  const admins = (users ?? []).filter((u) => u.role === "ADMIN");
  const grants = useQueries({
    queries: admins.map((u) => ({ queryKey: ["grants", u.id], queryFn: () => getUserGrants(u.id) })),
  });
  const effectiveById: Record<string, string[] | undefined> = {};
  admins.forEach((u, i) => (effectiveById[u.id] = grants[i]?.data?.effectivePermissionKeys));
  return superAdminIds(admins, effectiveById);
}
