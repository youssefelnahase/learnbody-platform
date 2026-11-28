"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Award,
  BookOpen,
  CreditCard,
  FileVideo,
  FolderOpen,
  GraduationCap,
  LayoutDashboard,
  Map as MapIcon,
  Menu,
  Percent,
  Plus,
  Receipt,
  Search,
  Settings,
  ShoppingBag,
  Users,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import type { AdminRole } from "@/lib/types";

interface AdminNavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  ownerOnly?: boolean;
}

const ADMIN_NAV: AdminNavItem[] = [
  { label: "Dashboard", href: "/admin", icon: LayoutDashboard },
  { label: "Modules", href: "/admin/courses", icon: BookOpen },
  { label: "Lessons", href: "/admin/lessons", icon: FileVideo },
  { label: "Final Exams", href: "/admin/exams", icon: GraduationCap },
  { label: "Certificates", href: "/admin/certificates", icon: Award },
  { label: "Learning Paths", href: "/admin/paths", icon: MapIcon },
  { label: "Products", href: "/admin/products", icon: CreditCard },
  { label: "Students", href: "/admin/students", icon: Users, ownerOnly: true },
  { label: "Orders", href: "/admin/orders", icon: ShoppingBag, ownerOnly: true },
  { label: "Payments", href: "/admin/payments", icon: Receipt, ownerOnly: true },
  { label: "Media Library", href: "/admin/media", icon: FolderOpen },
  { label: "Discounts", href: "/admin/discounts", icon: Percent, ownerOnly: true },
  { label: "Settings", href: "/admin/settings", icon: Settings, ownerOnly: true },
];

export function AdminShell({
  userName,
  role,
  children,
}: {
  userName: string;
  role: AdminRole;
  children: React.ReactNode;
}) {
  const pathname = usePathname() || "/admin";
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const visibleNav = ADMIN_NAV.filter((item) => !item.ownerOnly || role === "owner");
  const currentTitle =
    visibleNav.find((n) => (n.href === "/admin" ? pathname === "/admin" : pathname.startsWith(n.href)))
      ?.label ?? "Dashboard";

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    router.push(`/admin/lessons?q=${encodeURIComponent(searchQuery.trim())}`);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#0F2640] text-[#B8C6D4] w-[240px] shrink-0">
      <div>
        <div className="px-5 pt-5 pb-4 border-b border-white/10">
          <Link href="/admin" className="block">
            <BrandLogo variant="dark" />
          </Link>
          <p className="mt-3 text-[11px] font-bold uppercase tracking-widest text-[#B8C6D4]/70">
            ADMIN
          </p>
        </div>

        <nav className="p-3 space-y-1">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-[#1B3A5C] text-white font-bold"
                    : "text-[#B8C6D4] hover:bg-white/5 hover:text-white"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                    active ? "bg-[#C9A84C]" : "bg-transparent"
                  }`}
                />
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bottom Owner Card matching mockup 08 */}
      <div className="p-4 border-t border-white/10 flex items-center gap-3">
        <span className="h-9 w-9 rounded-full bg-[#C9A84C] text-[#0F2640] font-extrabold text-xs flex items-center justify-center shrink-0 font-latin">
          YE
        </span>
        <div className="min-w-0">
          <p className="text-xs font-bold text-white truncate">{userName || "Youssef El-Nahas"}</p>
          <p className="text-[11px] text-[#B8C6D4] truncate">
            {role === "owner" ? "Admin" : "Editor"} •{" "}
            <Link href="/" className="text-[#38BDF8] hover:underline">
              View site →
            </Link>
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <div dir="ltr" className="min-h-screen flex bg-[#F5F0E8] text-[#1E293B]">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block sticky top-0 h-screen">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="relative z-10 h-full">{sidebarContent}</div>
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setSidebarOpen(false)}
            className="flex-1 bg-black/50"
          />
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="absolute top-4 right-4 z-20 rounded-full bg-white p-2 text-[#0F2640]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* White Top Bar matching mockup 08 */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden rounded-lg p-2 text-[#0F2640] hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-lg sm:text-xl font-extrabold text-[#0F2640]">{currentTitle}</h1>
          </div>

          <form onSubmit={handleSearch} className="hidden sm:flex flex-1 max-w-sm">
            <div className="relative w-full">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5A6B7C]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search lessons, students, orders..."
                className="w-full h-10 rounded-full border border-slate-200 bg-[#F8FAFC] pl-10 pr-4 text-xs text-[#1E293B] focus:border-[#38BDF8] focus:bg-white focus:outline-none"
              />
            </div>
          </form>

          <Link
            href="/admin/lessons?new=1"
            className="lb-btn-gold h-10 px-4 sm:px-5 text-xs inline-flex items-center gap-1.5 shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Add lesson</span>
          </Link>
        </header>

        <main className="flex-1 p-4 sm:p-6 space-y-6">{children}</main>
      </div>
    </div>
  );
}
