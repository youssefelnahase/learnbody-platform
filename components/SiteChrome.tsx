"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { BottomNav } from "@/components/BottomNav";
import type { AuthSessionUser } from "@/lib/auth-guards";

const CHROMELESS_PREFIXES = [
  "/admin",
  "/auth",
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
];

export function SiteChrome({
  user,
  blogUrl,
  children,
}: {
  user: AuthSessionUser | null;
  blogUrl: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname() || "/";
  const cleanPath = pathname.replace(/^\/ar(?=\/|$)/, "") || "/";
  const hideChrome = CHROMELESS_PREFIXES.some((prefix) => cleanPath.startsWith(prefix));

  if (hideChrome) {
    return <>{children}</>;
  }

  return (
    <>
      <Header user={user} blogUrl={blogUrl} />
      <main className="flex-1 flex flex-col">{children}</main>
      <Footer blogUrl={blogUrl} />
      <BottomNav />
    </>
  );
}
