import type { ContentStatus } from "@/lib/types";

/**
 * Visibility rank: higher = more visible to the public.
 *
 * The course status is the single source of truth for visibility — a
 * lesson can never be more visible than its course. The public catalog
 * already enforces this (course filtered first, then lessons); the admin
 * uses the same rule so a course and its lessons can never disagree.
 */
export const STATUS_RANK: Record<ContentStatus, number> = {
  draft: 0,
  in_review: 1,
  coming_soon: 2,
  published: 3,
};

/** The status the public actually sees for a lesson of a given course. */
export function effectiveStatus(
  lessonStatus: ContentStatus,
  courseStatus: ContentStatus
): ContentStatus {
  return STATUS_RANK[lessonStatus] <= STATUS_RANK[courseStatus]
    ? lessonStatus
    : courseStatus;
}
