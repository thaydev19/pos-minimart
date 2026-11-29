"use client";

// ============================================================================
// Auth Hook: Live Session, Roles & Permission Verifiers
// ============================================================================

import { useEffect } from "react";
import { useAuthStore } from "../stores/auth.store";
import { canAccessBackoffice } from "../utils/auth.util";
import { authApi } from "../api/auth.api";
import {
  canRoleAccessRoute,
  getDefaultRouteForRole,
  resolveEffectiveRoleId,
  useRolePermissionsStore,
} from "../stores/rolePermissions.store";

let authSubscriptionRegistered = false;

export function useAuth() {
  const user = useAuthStore((s) => s.user);
  const isLoading = useAuthStore((s) => s.isLoading);
  const isInitialized = useAuthStore((s) => s.isInitialized);
  const initAuth = useAuthStore((s) => s.initAuth);
  const login = useAuthStore((s) => s.login);
  const loginWithPin = useAuthStore((s) => s.loginWithPin);
  const logout = useAuthStore((s) => s.logout);
  const requireManagerPin = useAuthStore((s) => s.requireManagerPin);

  // Subscribe reactively to dynamic role permissions so UI updates immediately when edited
  const roles = useRolePermissionsStore((s) => s.roles);
  const userRoleOverrides = useRolePermissionsStore((s) => s.userRoleOverrides);

  useEffect(() => {
    if (!isInitialized) {
      initAuth();
    }
  }, [isInitialized, initAuth]);

  // Register a single global Supabase auth listener instead of one per component
  useEffect(() => {
    if (authSubscriptionRegistered) return;
    authSubscriptionRegistered = true;

    const { data: subscription } = authApi.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        if (!useAuthStore.getState().user && session?.user) {
          useAuthStore.getState().initAuth();
        }
      }
    });

    return () => {
      authSubscriptionRegistered = false;
      subscription?.subscription?.unsubscribe();
    };
  }, []);

  const rawRole = user?.role;
  const effectiveRole = user ? resolveEffectiveRoleId(user.id, rawRole) : undefined;
  const roleDef = effectiveRole
    ? roles.find((r) => r.id === effectiveRole)
    : undefined;
  const baseRole = roleDef?.baseRole || effectiveRole;

  const isOwner = baseRole === "owner" || rawRole === "owner" || rawRole === "super_admin";
  const isManager = isOwner || baseRole === "store_manager" || rawRole === "store_manager";
  const isCashier = !isManager && Boolean(user);

  const allowedMenus = roleDef?.allowedMenus || (effectiveRole ? [] : []);
  const canAccessMenu = (pathname: string) =>
    Boolean(effectiveRole && canRoleAccessRoute(effectiveRole, pathname));

  // Keep userRoleOverrides referenced so reactive updates always re-evaluate effectiveRole
  void userRoleOverrides;

  return {
    user,
    role: effectiveRole,
    rawRole,
    isLoading: isLoading || !isInitialized,
    isAuthenticated: Boolean(user),
    isOwner,
    isManager,
    isCashier,
    allowedMenus,
    defaultRoute: getDefaultRouteForRole(effectiveRole),
    canAccessMenu,
    canAccessBackoffice: canAccessBackoffice(effectiveRole),
    login,
    loginWithPin,
    logout,
    requireManagerPin,
  };
}
