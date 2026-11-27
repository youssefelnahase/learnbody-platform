import type { Metadata } from "next";
import { buildAlternates, getServerLocale } from "@/lib/i18n/server";
import { StaticPageShell } from "@/components/StaticPageShell";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerLocale();
  return {
    title: locale === "ar" ? "عن LearnBody" : "About LearnBody",
    alternates: buildAlternates("/about", locale),
  };
}

export default function AboutPage() {
  return (
    <StaticPageShell
      titleEn="About LearnBody"
      titleAr="عن منصة LearnBody"
      subtitleEn="Learn your body, in 60 seconds — built for medical and health-science students."
      subtitleAr="اتعلّم جسمك في 60 ثانية — منصة مصممة لطلبة الطب والعلوم الصحية."
      sections={[
        {
          headingEn: "Our Mission",
          headingAr: "رسالتنا",
          bodyEn:
            "LearnBody turns complex medical mechanisms into focused 60-second animated lessons paired with high-yield summaries, interactive MCQs, and smart flashcards. Every topic is medically reviewed before publication.",
          bodyAr:
            "تحوّل LearnBody الآليات الطبية المعقدة إلى فيديوهات أنيميشن مركّزة مدتها نحو 60 ثانية، يتبعها ملخص عالي الفائدة وأسئلة MCQ وفلاش كاردز ذكية. كل موضوع يمر بمراجعة طبية قبل النشر.",
        },
        {
          headingEn: "Founder & Editorial Standard",
          headingAr: "المؤسس ومعيار المراجعة",
          bodyEn:
            "Founded by Youssef El-Nahas (Medical Student & Researcher, Faculty of Medicine, Al-Azhar University, Cairo) as part of the elnahas.pp.ua medical education ecosystem alongside blog.elnahas.pp.ua.",
          bodyAr:
            "أسسها يوسف النحاس (طالب طب وباحث، كلية الطب، جامعة الأزهر بالقاهرة) كجزء من منظومة التعليم الطبي التابعة لموقع elnahas.pp.ua ومدونة blog.elnahas.pp.ua.",
        },
        {
          headingEn: "Medical Disclaimer",
          headingAr: "تنبيه طبي",
          bodyEn:
            "All lessons and study packs on LearnBody are strictly for medical education and exam preparation. They do not constitute medical diagnosis or treatment advice.",
          bodyAr:
            "جميع الدروس والملخصات على LearnBody مخصصة للتعليم الطبي والمذاكرة فقط، ولا تمثل تشخيصاً أو استشارة طبية علاجية.",
        },
      ]}
    />
  );
}
