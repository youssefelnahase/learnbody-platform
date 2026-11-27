import type { Metadata } from "next";
import { buildAlternates, getServerLocale } from "@/lib/i18n/server";
import { StaticPageShell } from "@/components/StaticPageShell";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  return {
    title: locale === "ar" ? "الأسئلة الشائعة" : "Frequently Asked Questions",
    alternates: buildAlternates("/faq", locale),
  };
}

export default function FaqPage() {
  return (
    <StaticPageShell
      titleEn="Frequently Asked Questions"
      titleAr="الأسئلة الشائعة"
      subtitleEn="Quick answers about free videos, study packs, bilingual support, and access."
      subtitleAr="إجابات سريعة حول الفيديوهات المجانية، حزم المذاكرة، واللغات."
      sections={[
        {
          headingEn: "Are the videos free?",
          headingAr: "هل مشاهدة الفيديوهات مجانية؟",
          bodyEn:
            "Yes. Watching animated lessons is always free for everyone, even without creating an account. Paid study packs unlock the full summary PDF, all 5 interactive MCQs, and all 6 smart flashcards with lifetime access.",
          bodyAr:
            "نعم، مشاهدة فيديوهات الأنيميشن مجانية دائماً للجميع حتى بدون حساب. الحزم المدفوعة تفتح لك الملخص الكامل PDF، وجميع الأسئلة الخمسة التفاعلية، والفلاش كاردز الستة مع وصول مدى الحياة.",
        },
        {
          headingEn: "What languages are supported?",
          headingAr: "ما اللغات المدعومة في المنصة؟",
          bodyEn:
            "LearnBody is English-first to align with medical school terminology globally. Arabic UI translation, subtitles, and optional dubbing tracks can be toggled anytime from the header or video player.",
          bodyAr:
            "المحتوى أصله إنجليزي ليتطابق مع مصطلحات كليات الطب، مع خيار التبديل للعربية (RTL) من الهيدر وتوفير الترجمة النصية والدبلجة العربية في المشغّل عند توفرها.",
        },
        {
          headingEn: "How do PDF downloads work?",
          headingAr: "كيف يعمل تحميل ملفات الملخص PDF؟",
          bodyEn:
            "After unlocking a study pack, you can download the summary PDF anytime from the course Notes tab or price card. Each download is dynamically licensed with your name and email.",
          bodyAr:
            "بعد تفعيل الحزمة، يمكنك تحميل ملف الملخص PDF في أي وقت من صفحة الكورس، وتُطبع بياناتك (الاسم والبريد) تلقائياً على صفحات الملف لحفظ حقوق الملكية.",
        },
      ]}
    />
  );
}
