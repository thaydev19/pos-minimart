"use client";

// ============================================================================
// AuthGuard: Route Protection & Role-Based Access Control (RBAC)
// Client-side execution for Next.js Static Export (Tauri, Capacitor, Web)
// Supports Offline POS Resilience
// ============================================================================

import React, { useEffect } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { ShieldAlert, ScanBarcode } from "lucide-react";
import { useAuth } from "../hooks/useAuth";
import { formatRoleLabel } from "../utils/auth.util";
import { BrandSplashScreen } from "@/components/BrandSplashScreen";

interface AuthGuardProps {
  children: React.ReactNode;
  requireBackoffice?: boolean;
}

export function AuthGuard({ children, requireBackoffice = false }: AuthGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const {
    user,
    role,
    isLoading,
    isAuthenticated,
    canAccessMenu,
    defaultRoute,
  } = useAuth();

  // If unauthenticated and finished loading, automatically redirect to login
  useEffect(() => {
    if (!isLoading && !isAuthenticated && pathname && !pathname.startsWith("/login")) {
      router.replace("/login");
    }
  }, [isLoading, isAuthenticated, pathname, router]);

  // Show the same brand Loading screen during auth init AND logout transitions
  if (isLoading || !user) {
    return <BrandSplashScreen message="ກຳລັງໂຫຼດຂໍ້ມູນລະບົບ..." />;
  }

  const targetPath = pathname || (requireBackoffice ? "/dashboard" : "/pos");
  const isAllowed = canAccessMenu(targetPath);

  if (!isAllowed) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center p-8 text-center min-h-[70vh]">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-700 mb-3 border border-amber-200 shadow-xs">
          <ShieldAlert className="h-8 w-8" />
        </div>
        <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
          ບໍ່ມີສິດເຂົ້າເຖິງໜ້ານີ້ (Access Denied)
        </h2>
        <p className="text-xs text-slate-500 max-w-md mt-1.5 leading-relaxed">
          ບັນຊີຂອງທ່ານ (<strong>{user.full_name_lo}</strong> • {formatRoleLabel(role)}) ບໍ່ໄດ້ຮັບອະນຸຍາດໃຫ້ເຂົ້າເຖິງພາກສ່ວນນີ້.
        </p>

        <Link
          href={defaultRoute}
          className="mt-6 flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-700 transition-all cursor-pointer"
        >
          <ScanBarcode className="h-4 w-4" />
          <span>ກັບໄປທີ່ໜ້າຫຼັກທີ່ອະນຸຍາດ</span>
        </Link>
      </div>
    );
  }

  return <>{children}</>;
}
