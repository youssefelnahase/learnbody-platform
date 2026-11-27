import React from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth-guards";
import { AdminShell } from "@/components/AdminShell";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user || !user.role) {
    redirect("/login?next=/admin");
  }

  return (
    <AdminShell userName={user.name || "Youssef El-Nahas"} role={user.role}>
      {children}
    </AdminShell>
  );
}
