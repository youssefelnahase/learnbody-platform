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
      subtitleEn="All sales are final once your module is activated."
      subtitleAr="جميع المبيعات نهائية بمجرد تفعيل الموديول."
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
          headingEn: "No Refunds After Activation",
          headingAr: "لا استرجاع بعد التفعيل",
          bodyEn:
            "All sales are final. Once your payment is received and your module is activated, the purchase cannot be refunded or exchanged — including if you have not finished the module.",
          bodyAr:
            "جميع المبيعات نهائية. بمجرد استلام الدفع وتفعيل الموديول، لا يمكن استرجاع المبلغ أو استبداله — حتى لو لم تكمل الموديول.",
        },
        {
          headingEn: "Exceptions: Duplicate Charge or Technical Fault",
          headingAr: "الاستثناءات: خصم مكرر أو عطل تقني",
          bodyEn:
            "If a payment was charged twice by mistake, or a technical fault prevents access to a module you paid for, contact support@elnahas.pp.ua within 7 days and we will fix the access or refund the duplicate charge.",
          bodyAr:
            "أما إذا تم خصم المبلغ مرتين بالخطأ، أو منعك عطل تقني من الوصول لموديول دفعت ثمنه، راسلنا على support@elnahas.pp.ua خلال 7 أيام وسنصلح الوصول أو نعيد المبلغ المخصوم بالخطأ.",
        },
      ]}
    />
  );
}
