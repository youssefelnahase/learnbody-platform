import type { Metadata } from "next";
import { buildAlternates, getServerLocale } from "@/lib/i18n/server";
import { StaticPageShell } from "@/components/StaticPageShell";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  return {
    title: locale === "ar" ? "تواصل معنا" : "Contact Us",
    alternates: buildAlternates("/contact", locale),
  };
}

export default function ContactPage() {
  return (
    <StaticPageShell
      titleEn="Contact LearnBody"
      titleAr="تواصل معنا"
      subtitleEn="Questions, medical feedback, or account support."
      subtitleAr="للاستفسارات أو الملاحظات الطبية أو دعم الحسابات."
      sections={[
        {
          headingEn: "Official Support Email",
          headingAr: "البريد الرسمي للدعم",
          bodyEn: "support@elnahas.pp.ua",
          bodyAr: "support@elnahas.pp.ua",
        },
        {
          headingEn: "Medical Blog & Portfolio",
          headingAr: "المدونة والموقع الرئيسي",
          bodyEn: "Blog: https://blog.elnahas.pp.ua\nMain site: https://elnahas.pp.ua",
          bodyAr: "المدونة: https://blog.elnahas.pp.ua\nالموقع الرئيسي: https://elnahas.pp.ua",
        },
      ]}
    />
  );
}
