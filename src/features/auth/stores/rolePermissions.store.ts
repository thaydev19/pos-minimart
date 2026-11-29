// ============================================================================
// Role Permissions Store: Dynamic RBAC Roles & Per-Menu Visibility
// Persisted locally so custom roles & menu toggles take effect instantaneously
// ============================================================================

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import {
  ALL_MENU_HREFS,
  DEFAULT_ROLE_DEFINITIONS,
  RoleDefinition,
} from "../constants/role-permissions.constants";

export const ROLE_PERMISSIONS_STORAGE_KEY = "quickone_role_permissions_v1";

function normalizePathname(pathname: string): string {
  if (!pathname || pathname === "/") return "/pos";
  const matched = ALL_MENU_HREFS.find(
    (href) => pathname === href || pathname.startsWith(`${href}/`)
  );
  return matched || pathname;
}

interface RolePermissionsState {
  roles: RoleDefinition[];
  /** Optional mapping when a staff user is assigned a custom role ID while DB enum keeps baseRole */
  userRoleOverrides: Record<string, string>;

  addRole: (input: Omit<RoleDefinition, "id" | "isSystem"> & { id?: string }) => RoleDefinition;
  updateRole: (
    roleId: string,
    updates: Partial<Omit<RoleDefinition, "id" | "isSystem">>
  ) => void;
  deleteRole: (roleId: string) => void;
  setUserRoleOverride: (userId: string, roleId: string | null) => void;
  resetToDefaults: () => void;
}

export const useRolePermissionsStore = create<RolePermissionsState>()(
  persist(
    (set, get) => ({
      roles: DEFAULT_ROLE_DEFINITIONS,
      userRoleOverrides: {},

      addRole: (input) => {
        const cleanSlug = (input.id || input.name_en || input.name_lo)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "_")
          .replace(/^_+|_+$/g, "");
        const baseId = cleanSlug || `role_${Date.now().toString().slice(-5)}`;
        const existingIds = new Set(get().roles.map((r) => r.id));
        const finalId = existingIds.has(baseId)
          ? `${baseId}_${Date.now().toString().slice(-4)}`
          : baseId;

        const newRole: RoleDefinition = {
          id: finalId,
          baseRole: input.baseRole || "cashier",
          name_lo: input.name_lo.trim(),
          name_en: input.name_en?.trim() || finalId,
          description_lo: input.description_lo?.trim() || "",
          badgeClass: input.badgeClass || "bg-slate-100 text-slate-700 border-slate-200",
          allowedMenus: Array.from(new Set(input.allowedMenus)),
          isSystem: false,
        };

        set((state) => ({
          roles: [...state.roles, newRole],
        }));

        return newRole;
      },

      updateRole: (roleId, updates) => {
        set((state) => ({
          roles: state.roles.map((r) => {
            if (r.id !== roleId) return r;
            const nextMenus = updates.allowedMenus
              ? Array.from(new Set(updates.allowedMenus))
              : r.allowedMenus;

            // Keep /staff accessible on owner so administrator cannot lock themselves out
            const safeguardedMenus =
              r.id === "owner" && !nextMenus.includes("/staff")
                ? [...nextMenus, "/staff"]
                : nextMenus;

            return {
              ...r,
              ...updates,
              allowedMenus: safeguardedMenus,
            };
          }),
        }));
      },

      deleteRole: (roleId) => {
        const target = get().roles.find((r) => r.id === roleId);
        if (!target || target.isSystem) return;

        set((state) => {
          const nextOverrides = { ...state.userRoleOverrides };
          for (const [uid, assignedRole] of Object.entries(nextOverrides)) {
            if (assignedRole === roleId) {
              delete nextOverrides[uid];
            }
          }
          return {
            roles: state.roles.filter((r) => r.id !== roleId),
            userRoleOverrides: nextOverrides,
          };
        });
      },

      setUserRoleOverride: (userId, roleId) => {
        set((state) => {
          const next = { ...state.userRoleOverrides };
          if (!roleId || roleId === "owner" || roleId === "store_manager" || roleId === "cashier") {
            delete next[userId];
          } else {
            next[userId] = roleId;
          }
          return { userRoleOverrides: next };
        });
      },

      resetToDefaults: () => {
        set({
          roles: DEFAULT_ROLE_DEFINITIONS,
          userRoleOverrides: {},
        });
      },
    }),
    {
      name: ROLE_PERMISSIONS_STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      merge: (persistedState, currentState) => {
        const persisted = (persistedState as Partial<RolePermissionsState>) || {};
        const storedRoles = Array.isArray(persisted.roles) ? persisted.roles : [];
        const byId = new Map<string, RoleDefinition>();

        // Ensure all built-in system roles exist even after upgrades
        for (const def of DEFAULT_ROLE_DEFINITIONS) {
          byId.set(def.id, def);
        }
        for (const role of storedRoles) {
          if (role && role.id) {
            byId.set(role.id, {
              ...role,
              baseRole: role.baseRole || "cashier",
              allowedMenus: Array.isArray(role.allowedMenus) ? role.allowedMenus : [],
            });
          }
        }

        return {
          ...currentState,
          roles: Array.from(byId.values()),
          userRoleOverrides: persisted.userRoleOverrides || {},
        };
      },
    }
  )
);

/**
 * Resolves the effective role ID for a user (checking custom role override map first).
 */
export function resolveEffectiveRoleId(
  userId?: string | null,
  rawRole?: string | null
): string {
  if (userId) {
    const override = useRolePermissionsStore.getState().userRoleOverrides[userId];
    if (override) return override;
  }
  if (!rawRole) return "cashier";
  if (rawRole === "super_admin") return "owner";
  return rawRole;
}

/**
 * Returns the RoleDefinition matching a role ID (or fallback).
 */
export function getRoleDefinition(roleId?: string | null): RoleDefinition | undefined {
  if (!roleId) return undefined;
  const normalized = roleId === "super_admin" ? "owner" : roleId;
  return useRolePermissionsStore
    .getState()
    .roles.find((r) => r.id === normalized);
}

/**
 * Checks whether a role is allowed to access and view a given menu href/pathname.
 */
export function canRoleAccessRoute(
  roleId?: string | null,
  pathname?: string | null
): boolean {
  if (!roleId || !pathname) return false;
  if (roleId === "super_admin") return true;

  const def = getRoleDefinition(roleId);
  if (!def) {
    // Safe fallback if unknown role
    return pathname === "/pos" || pathname === "/orders";
  }

  const targetHref = normalizePathname(pathname);
  return def.allowedMenus.includes(targetHref);
}

/**
 * Returns the first allowed menu route for a role (defaults to /pos when permitted).
 */
export function getDefaultRouteForRole(roleId?: string | null): string {
  const def = getRoleDefinition(roleId);
  if (!def || def.allowedMenus.length === 0) return "/pos";
  if (def.allowedMenus.includes("/pos")) return "/pos";
  return def.allowedMenus[0];
}
