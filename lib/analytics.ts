declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

export type LearnBodyEvent =
  | "video_play"
  | "begin_checkout"
  | "purchase"
  | "quiz_answer"
  | "flashcard_review";

export function trackEvent(event: LearnBodyEvent, params?: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  if (typeof window.gtag === "function") {
    window.gtag("event", event, params ?? {});
  }
}
