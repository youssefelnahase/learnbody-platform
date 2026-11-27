import type { Metadata } from "next";
import { buildAlternates, getServerLocale } from "@/lib/i18n/server";
import { StaticPageShell } from "@/components/StaticPageShell";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  return {
    title: locale === "ar" ? "الشروط والأحكام" : "Terms of Service",
    alternates: buildAlternates("/terms", locale),
  };
}

export default function TermsPage() {
  return (
    <StaticPageShell
      titleEn="Terms of Service"
      titleAr="الشروط والأحكام"
      subtitleEn="Effective November 2026 — LearnBody (learn.elnahas.pp.ua)."
      subtitleAr="سارية اعتباراً من نوفمبر 2026 — منصة LearnBody."
      sections={[
        {
          headingEn: "1. Personal Educational License",
          headingAr: "1. رخصة الاستخدام الشخصي التعليمي",
          bodyEn:
            "Purchased study packs (summary PDFs, MCQs, and flashcards) are licensed strictly to your individual account for personal study. Sharing, redistributing, or reselling downloaded watermarked PDFs or course assets is prohibited.",
          bodyAr:
            "الحزم المدفوعة (ملفات الـ PDF والأسئلة والفلاش كاردز) مخصصة لاستخدامك الشخصي فقط عبر حسابك. يُمنع إعادة نشر أو توزيع أو بيع ملفات الـ PDF المختومة أو محتوى المنصة.",
        },
        {
          headingEn: "2. Account Security",
          headingAr: "2. أمان الحساب",
          bodyEn:
            "You are responsible for maintaining the confidentiality of your password and account. Accounts showing automated scraping or credential sharing may be suspended.",
          bodyAr:
            "أنت مسؤول عن سرية كلمة المرور وحسابك. يحق للإدارة تعليق أي حساب يثبت استخدامه في مشاركة البيانات أو السحب الآلي للمحتوى.",
        },
        {
          headingEn: "3. Contact",
          headingAr: "3. التواصل",
          bodyEn: "For support or legal inquiries, contact support@elnahas.pp.ua.",
          bodyAr: "للاستفسارات أو الدعم، تواصل معنا عبر البريد الرسمي: support@elnahas.pp.ua.",
        },
      ]}
    />
  );
}
