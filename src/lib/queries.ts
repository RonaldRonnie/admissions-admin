import { useQuery } from "@tanstack/react-query";
import { ApiError } from "../api/client";
import {
  adminHealth,
  getAdmissionsAnalytics,
  getAdmissionsStats,
  getEnrollmentStatistics,
  getStudentStatistics,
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

/** A 403/404 means this API build or account doesn't offer the data, not that it's broken. */
export function isUnavailable(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 403 || error.status === 404);
}
