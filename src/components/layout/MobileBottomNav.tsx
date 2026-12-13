"use client";

// ============================================================================
// MobileBottomNav: Thumb-Zone Bottom Tab Bar for Mobile Backoffice (< 768px)
// Hidden strictly from md (>= 768px) upward so Desktop & POS remain untouched
// Respects RBAC permissions & iOS/Android safe-area-inset-bottom
// ============================================================================

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Receipt,
  Package,
  Boxes,
  Menu,
} from "lucide-react";
import { useAuth } from "@/features/auth";
import { triggerHapticFeedback } from "@/utils/haptics";

interface MobileBottomNavProps {
  onOpenMore: () => void;
  isMoreOpen?: boolean;
}

interface PrimaryTabItem {
  href: string;
  label: string;
  icon: React.ElementType;
}

const PRIMARY_MOBILE_TABS: PrimaryTabItem[] = [
  {
    href: "/dashboard",
    label: "ພາບລວມ",
    icon: LayoutDashboard,
  },
  {
    href: "/orders",
    label: "ປະຫວັດບິນ",
    icon: Receipt,
  },
  {
    href: "/products",
    label: "ສິນຄ້າ",
    icon: Package,
  },
  {
    href: "/inventory",
    label: "ສາງ FEFO",
    icon: Boxes,
  },
];

export function MobileBottomNav({
  onOpenMore,
  isMoreOpen = false,
}: MobileBottomNavProps) {
  const pathname = usePathname();
  const { canAccessMenu } = useAuth();

  const visibleTabs = PRIMARY_MOBILE_TABS.filter((tab) =>
    canAccessMenu(tab.href)
  );

  const isPrimaryMatched = visibleTabs.some(
    (tab) => pathname === tab.href || pathname.startsWith(tab.href + "/")
  );
  const isMoreActive = isMoreOpen || !isPrimaryMatched;

  return (
    <nav
      aria-label="Mobile Navigation"
      style={{ paddingBottom: "env(safe-area-inset-bottom, 0px)" }}
      className="md:hidden shrink-0 w-full border-t border-zinc-200/90 bg-white/95 backdrop-blur-md shadow-[0_-2px_10px_rgba(15,23,42,0.04)] select-none z-30"
    >
      <div className="grid grid-flow-col auto-cols-fr items-stretch px-1">
        {visibleTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive =
            pathname === tab.href || pathname.startsWith(tab.href + "/");

          return (
            <Link
              key={tab.href}
              href={tab.href}
              onClick={() => triggerHapticFeedback(15)}
              className={`relative flex min-h-[54px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 transition-colors touch-manipulation ${
                isActive
                  ? "text-emerald-700 font-extrabold"
                  : "text-slate-500 hover:text-slate-800 font-semibold"
              }`}
            >
              {isActive && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 h-0.5 w-7 rounded-b-full bg-emerald-600" />
              )}
              <div
                className={`flex h-7 w-10 items-center justify-center rounded-xl transition-colors ${
                  isActive ? "bg-emerald-50 text-emerald-700" : ""
                }`}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
              </div>
              <span className="text-[10.5px] leading-tight truncate max-w-full">
                {tab.label}
              </span>
            </Link>
          );
        })}

        <button
          type="button"
          onClick={() => {
            triggerHapticFeedback(20);
            onOpenMore();
          }}
          className={`relative flex min-h-[54px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 transition-colors cursor-pointer touch-manipulation ${
            isMoreActive
              ? "text-emerald-700 font-extrabold"
              : "text-slate-500 hover:text-slate-800 font-semibold"
          }`}
        >
          {isMoreActive && (
            <span className="absolute top-0 left-1/2 -translate-x-1/2 h-0.5 w-7 rounded-b-full bg-emerald-600" />
          )}
          <div
            className={`flex h-7 w-10 items-center justify-center rounded-xl transition-colors ${
              isMoreActive ? "bg-emerald-50 text-emerald-700" : ""
            }`}
          >
            <Menu className="h-4.5 w-4.5 shrink-0" />
          </div>
          <span className="text-[10.5px] leading-tight truncate max-w-full">
            ເມນູອື່ນ
          </span>
        </button>
      </div>
    </nav>
  );
}
