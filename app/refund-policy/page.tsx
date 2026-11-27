import type { Metadata } from "next";
import { buildAlternates, getServerLocale } from "@/lib/i18n/server";
import { StaticPageShell } from "@/components/StaticPageShell";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  return {
    title: locale === "ar" ? "سياسة الاسترجاع" : "Refund Policy",
    alternates: buildAlternates("/refund-policy", locale),
  };
}

export default function RefundPolicyPage() {
  return (
    <StaticPageShell
      titleEn="Refund Policy"
      titleAr="سياسة الاسترجاع"
      subtitleEn="Fair, transparent policy once online checkout launches."
      subtitleAr="سياسة واضحة وعادلة عند تفعيل بوابة الدفع الإلكتروني."
      sections={[
        {
          headingEn: "Free Preview Before Purchase",
          headingAr: "معاينة مجانية قبل الشراء",
          bodyEn:
            "Every topic offers the full video lesson free plus 1 sample MCQ and 1 sample flashcard before purchase so you can evaluate the quality in advance.",
          bodyAr:
            "يتيح كل موضوع مشاهدة الفيديو كاملاً مجاناً مع سؤال تجريبي وبطاقة فلاش للمعاينة قبل الشراء لتتأكد من جودة المحتوى.",
        },
        {
          headingEn: "Refund Requests",
          headingAr: "طلبات الاسترجاع",
          bodyEn:
            "Once payments launch, if you encounter a technical issue preventing access to an unlocked study pack or duplicate charge, contact support@elnahas.pp.ua within 7 days of purchase for resolution or refund.",
          bodyAr:
            "عند تفعيل الدفع، إذا واجهتك مشكلة تقنية تمنع الوصول لحزمة اشتريتها أو حدث خصم مكرر، تواصل مع support@elnahas.pp.ua خلال 7 أيام لحل المشكلة أو رد المبلغ.",
        },
      ]}
    />
  );
}
