export type Locale = "en" | "ar";
export type CategorySlug = "physiology" | "anatomy" | "internal" | "cardiology" | "pharma";
export type CourseLevel = "beginner" | "intermediate" | "advanced";
export type ContentStatus = "draft" | "in_review" | "coming_soon" | "published";
export type AdminRole = "owner" | "editor";

export interface Profile {
  id: string;
  name: string;
  email: string;
  preferred_locale: Locale;
  created_at: string;
  updated_at: string;
}

export interface AdminRecord {
  id: string;
  user_id: string;
  role: AdminRole;
  granted_by: string | null;
  granted_at: string;
}

export interface Course {
  id: string;
  slug: string;
  title_en: string;
  title_ar: string | null;
  description_en: string;
  description_ar: string | null;
  category: CategorySlug;
  level: CourseLevel;
  price_egp: number;
  old_price_egp: number | null;
  thumbnail_key: string | null;
  badge: "bestseller" | "new" | "coming_soon" | null;
  learning_outcomes_en: string[];
  learning_outcomes_ar: string[];
  instructor_name: string;
  instructor_title_en: string;
  instructor_title_ar: string | null;
  prerequisite_course_id: string | null;
  rating_avg: number;
  rating_count: number;
  students_count: number;
  status: ContentStatus;
  created_at: string;
  updated_at: string;
}

export interface Module {
  id: string;
  course_id: string;
  title_en: string;
  title_ar: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface Lesson {
  id: string;
  module_id: string;
  slug: string;
  title_en: string;
  title_ar: string | null;
  summary_preview_en: string | null;
  summary_preview_ar: string | null;
  video_duration_sec: number;
  sort_order: number;
  r2_video_key: string | null;
  r2_audio_dub_ar_key: string | null;
  r2_subtitles_en_key: string | null;
  r2_subtitles_ar_key: string | null;
  transcript_en: string | null;
  transcript_ar: string | null;
  is_video_free: boolean;
  status: ContentStatus;
  medical_reviewed_at: string | null;
  medical_reviewed_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface LessonAsset {
  id: string;
  lesson_id: string;
  summary_en: string | null;
  summary_ar: string | null;
  summary_points_en: string[];
  summary_points_ar: string[];
  r2_pdf_en_key: string | null;
  r2_pdf_ar_key: string | null;
  created_at: string;
  updated_at: string;
}

export interface Question {
  id: string;
  lesson_id: string;
  question_en: string;
  question_ar: string | null;
  options_en: string[];
  options_ar: string[] | null;
  correct_index: number;
  explanation_en: string;
  explanation_ar: string | null;
  is_free_preview: boolean;
  sort_order: number;
}

export interface Flashcard {
  id: string;
  lesson_id: string;
  front_en: string;
  front_ar: string | null;
  back_en: string;
  back_ar: string | null;
  is_free_preview: boolean;
  sort_order: number;
}

export interface LearningPath {
  id: string;
  slug: string;
  title_en: string;
  title_ar: string | null;
  description_en: string;
  description_ar: string | null;
  category: CategorySlug | null;
  course_ids: string[];
  total_hours: number;
  status: "draft" | "coming_soon" | "published";
  sort_order: number;
}

export interface Purchase {
  id: string;
  user_id: string;
  course_id: string | null;
  lesson_id: string | null;
  price_paid_egp: number;
  currency: string;
  discount_code: string | null;
  payment_provider: string;
  payment_ref: string | null;
  status: "pending" | "paid" | "refunded" | "manual_grant";
  granted_by: string | null;
  purchased_at: string;
}

export interface LessonProgress {
  id: string;
  user_id: string;
  course_id: string;
  lesson_id: string;
  questions_answered: number;
  questions_correct: number;
  flashcards_reviewed: number;
  flashcards_known: number;
  video_watched_pct: number;
  completed: boolean;
  last_accessed_at: string;
  updated_at: string;
}

export interface CourseReview {
  id: string;
  user_id: string;
  course_id: string;
  reviewer_name: string;
  reviewer_subtitle: string | null;
  rating: number;
  review_text: string;
  is_approved: boolean;
  created_at: string;
}

export interface Discount {
  id: string;
  code: string;
  pct_off: number;
  valid_from: string | null;
  valid_to: string | null;
  max_uses: number | null;
  uses: number;
  is_active: boolean;
  created_at: string;
}

export interface MediaAsset {
  id: string;
  title: string;
  r2_key: string;
  file_type: "video" | "audio" | "subtitle" | "pdf" | "image";
  mime_type: string | null;
  size_bytes: number | null;
  lesson_id: string | null;
  uploaded_by: string | null;
  created_at: string;
}

export interface WaitlistEntry {
  id: string;
  email: string;
  product_or_course: string;
  course_id: string | null;
  user_id: string | null;
  locale: Locale;
  created_at: string;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export type PaymentMethod = "vodafone_cash" | "instapay";
export type ManualPaymentStatus = "pending" | "approved" | "rejected";

/**
 * One manual (local) payment order: a buyer pays with Vodafone Cash or
 * InstaPay, uploads a photo of the receipt, and the owner approves or
 * rejects it in /admin/payments. Approving creates one `purchases` row
 * per course (status 'paid'), which is what unlocks the course.
 */
export interface ManualPayment {
  id: string;
  user_id: string;
  course_ids: string[];
  total_egp: number;
  discount_code: string | null;
  discount_egp: number;
  payment_method: PaymentMethod;
  sender_name: string | null;
  sender_phone: string | null;
  receipt_r2_key: string;
  receipt_mime: string | null;
  status: ManualPaymentStatus;
  admin_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

export const CATEGORIES: Array<{
  slug: CategorySlug;
  color: string;
  letterEn: string;
  letterAr: string;
  plannedCount: number;
}> = [
  { slug: "physiology", color: "#38BDF8", letterEn: "P", letterAr: "ف", plannedCount: 15 },
  { slug: "anatomy", color: "#C9A84C", letterEn: "A", letterAr: "ت", plannedCount: 10 },
  { slug: "internal", color: "#10B981", letterEn: "I", letterAr: "ب", plannedCount: 11 },
  { slug: "cardiology", color: "#E07A6E", letterEn: "C", letterAr: "ق", plannedCount: 4 },
  { slug: "pharma", color: "#8B5CF6", letterEn: "Ph", letterAr: "ف", plannedCount: 10 },
];

/**
 * Full English category names, shared by the admin (which used to render the
 * raw slugs "internal" / "pharma") and matching the public labels in
 * messages/en.json ("Internal Medicine" / "Pharmacology").
 */
export const CATEGORY_LABELS: Record<CategorySlug, string> = {
  physiology: "Physiology",
  anatomy: "Anatomy",
  internal: "Internal Medicine",
  cardiology: "Cardiology",
  pharma: "Pharmacology",
};
