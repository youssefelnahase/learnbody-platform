import React from "react";
import type { Metadata } from "next";
import { Cairo, Cinzel, Montserrat } from "next/font/google";
import "./globals.css";
import { getPublicConfig } from "@/lib/env";
import { getServerLocale } from "@/lib/i18n/server";
import { getPublicSettings } from "@/lib/data/catalog";
import { getCurrentUser } from "@/lib/auth-guards";
import { I18nProvider } from "@/components/I18nProvider";
import { SiteChrome } from "@/components/SiteChrome";

const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-montserrat",
  display: "swap",
});

const cairo = Cairo({
  subsets: ["arabic", "latin"],
  weight: ["400", "600", "700", "800"],
  variable: "--font-cairo",
  display: "swap",
});

const cinzel = Cinzel({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-cinzel",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "LearnBody — Learn your body, in 60 seconds.",
    template: "%s | LearnBody",
  },
  description:
    "Short 60-second animated medical lessons, high-yield summary PDFs, MCQs, and flashcards built for medical students.",
  icons: {
    icon: "/brand/logo-icon.png",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [locale, user, settings] = await Promise.all([
    getServerLocale(),
    getCurrentUser(),
    getPublicSettings(),
  ]);
  const { gaMeasurementId } = getPublicConfig();

  return (
    <html
      lang={locale}
      dir={locale === "ar" ? "rtl" : "ltr"}
      className={`${montserrat.variable} ${cairo.variable} ${cinzel.variable}`}
    >
      <body className="min-h-screen flex flex-col bg-white text-[#1E293B]">
        {gaMeasurementId && (
          <>
            <script
              async
              src={`https://www.googletagmanager.com/gtag/js?id=${gaMeasurementId}`}
            />
            <script
              dangerouslySetInnerHTML={{
                __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gaMeasurementId}');`,
              }}
            />
          </>
        )}
        <I18nProvider initialLocale={locale}>
          <SiteChrome user={user} blogUrl={settings.blogUrl}>
            {children}
          </SiteChrome>
        </I18nProvider>
      </body>
    </html>
  );
}
