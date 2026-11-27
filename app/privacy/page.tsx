import type { Metadata } from "next";
import { buildAlternates, getServerLocale } from "@/lib/i18n/server";
import { StaticPageShell } from "@/components/StaticPageShell";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  return {
    title: locale === "ar" ? "سياسة الخصوصية" : "Privacy Policy",
    alternates: buildAlternates("/privacy", locale),
  };
}

export default function PrivacyPage() {
  return (
    <StaticPageShell
      titleEn="Privacy Policy"
      titleAr="سياسة الخصوصية"
      subtitleEn="How LearnBody protects your account and learning data."
      subtitleAr="كيف تحمي منصة LearnBody بيانات حسابك وتقدّمك التعليمي."
      sections={[
        {
          headingEn: "1. Data We Collect",
          headingAr: "1. البيانات التي نجمعها",
          bodyEn:
            "When you register or join a waitlist, we store your name, email address, language preference, and your quiz/flashcard learning progress. We never store payment card numbers on LearnBody servers.",
          bodyAr:
            "عند إنشاء حساب أو التسجيل في قائمة الانتظار، نحفظ الاسم والبريد الإلكتروني واللغة المفضلة وتقدّمك في الأسئلة والفلاش كاردز. لا نحفظ أي بيانات بطاقات بنكية على خوادم المنصة مطلقاً.",
        },
        {
          headingEn: "2. Content Watermarking",
          headingAr: "2. حماية المحتوى والعلامة المائية",
          bodyEn:
            "To protect educational materials, your account email may be displayed subtly in the video player, and your name and email are stamped onto downloaded study pack PDFs.",
          bodyAr:
            "لحماية المواد التعليمية، قد يظهر بريدك الإلكتروني بشكل خفيف داخل مشغّل الفيديو، كما يُطبع اسمك وبريدك على صفحات ملف الـ PDF عند تحميله.",
        },
        {
          headingEn: "3. Data Requests",
          headingAr: "3. طلبات الخصوصية وحذف البيانات",
          bodyEn:
            "To request deletion or export of your account data, email support@elnahas.pp.ua.",
          bodyAr:
            "لطلب تصدير بيانات حسابك أو حذفه، راسلنا على: support@elnahas.pp.ua.",
        },
      ]}
    />
  );
}
