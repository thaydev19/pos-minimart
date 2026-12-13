"use client";

// ============================================================================
// Backoffice Shell Layout: Collapsible AppSidebar + Sticky Topbar + Dynamic Pages
// Protected by 100% Real Supabase RBAC AuthGuard
// ============================================================================

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, ScanBarcode } from "lucide-react";
import { AppSidebar, BACKOFFICE_NAV_ITEMS } from "@/components/layout/AppSidebar";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { NetworkSyncBadge } from "@/components/NetworkSyncBadge";
import { HeaderRefreshButton } from "@/components/HeaderRefreshButton";
import { AuthGuard, UserProfileMenu, useAuth } from "@/features/auth";
import { ImageCleanupService } from "@/features/products/services/image-cleanup.service";

export default function BackofficeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { canAccessMenu } = useAuth();
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);

  const activeNavItem = BACKOFFICE_NAV_ITEMS.find(
    (item) =>
      pathname === item.href ||
      (item.href !== "/pos" && pathname.startsWith(item.href + "/"))
  );

  useEffect(() => {
    // Passive background cleanup: checks once a week during idle browser time
    ImageCleanupService.schedulePassiveCleanup(7);
  }, []);

  return (
    <AuthGuard requireBackoffice={true}>
      <div className="flex h-dvh w-screen overflow-hidden bg-[#F8F9FA] select-none text-slate-900 font-sans">
        {/* 1. Left Navigation Sidebar (Collapsible Desktop + Mobile Drawer) */}
        <AppSidebar
          mode="collapsible"
          isOpen={isMobileDrawerOpen}
          onClose={() => setIsMobileDrawerOpen(false)}
          collapsed={isSidebarCollapsed}
          onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
        />

        {/* 2. Main Work Area */}
        <div className="flex flex-1 flex-col overflow-hidden min-w-0">
          {/* Topbar: Mobile Toggle + Title + Sync Status + POS Quick Link + User */}
          <header className="flex h-13 w-full items-center justify-between border-b border-zinc-200/80 bg-white px-2.5 sm:px-5 shadow-2xs shrink-0 gap-2 sm:gap-3">
            {/* Left: Mobile Menu Trigger + Breadcrumb */}
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setIsMobileDrawerOpen(true)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 md:hidden transition-colors cursor-pointer shadow-2xs"
                title="ເມນູລະບົບ (Menu)"
              >
                <Menu className="h-4 w-4" />
              </button>

              {/* Desktop & POS (>= 640px): Original Breadcrumb */}
              <div className="hidden sm:flex items-center gap-1.5 text-xs">
                <span className="font-semibold text-slate-500">ລະບົບຫຼັງຮ້ານ</span>
                <span className="text-slate-300">/</span>
                <span className="font-bold text-slate-800">
                  Back-Office Management
                </span>
              </div>

              {/* Mobile (< 640px): Concise Active Section Title */}
              <span className="sm:hidden text-xs font-extrabold text-slate-800 truncate">
                {activeNavItem?.name || "ລະບົບຫຼັງຮ້ານ"}
              </span>

              {/* Online / Offline Status Icon at end of Header Brand */}
              <NetworkSyncBadge showText={false} className="ml-0.5 sm:ml-1 shrink-0" />
            </div>

            {/* Right: Quick POS Jump + Refresh Button + Real User Menu */}
            <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              {/* Quick POS Launch Button (only when role has /pos permission) */}
              {canAccessMenu("/pos") && (
                <Link
                  href="/pos"
                  className="flex h-9 sm:h-auto items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 active:scale-95 transition-all"
                  title="ຂາຍໜ້າຮ້ານ (POS)"
                >
                  <ScanBarcode className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">ຂາຍໜ້າຮ້ານ (POS)</span>
                </Link>
              )}

              {/* Refresh & Clear Cache Button (Icon only) */}
              <HeaderRefreshButton />

              {/* Real Staff Profile Card & Signout */}
              <UserProfileMenu />
            </div>
          </header>

          {/* Dynamic Route Content (Locked strictly to vertical touch scroll on page level) */}
          <main className="flex-1 overflow-y-auto overflow-x-hidden touch-pan-y overscroll-x-none will-change-scroll p-2.5 sm:p-5">
            {children}
          </main>

          {/* Mobile Thumb-Zone Bottom Tab Bar (Strictly < 768px, md:hidden) */}
          <MobileBottomNav
            onOpenMore={() => setIsMobileDrawerOpen(true)}
            isMoreOpen={isMobileDrawerOpen}
          />
        </div>
      </div>
    </AuthGuard>
  );
}
