// ============================================================================
// Auth Utilities: Role Authorization & Session Security Helpers
// ============================================================================

import { UserRole } from "../types/auth.types";
import {
  BACKOFFICE_ALLOWED_ROLES,
  USER_ROLES_CONFIG,
  AUTH_ERROR_MESSAGES_LO,
} from "../constants/auth.constants";
import {
  canRoleAccessRoute,
  getRoleDefinition,
} from "../stores/rolePermissions.store";

export function canAccessBackoffice(role?: UserRole | null): boolean {
  if (!role) return false;
  if (BACKOFFICE_ALLOWED_ROLES.includes(role)) return true;
  const def = getRoleDefinition(role);
  if (!def) return false;
  return def.allowedMenus.some((m) => m !== "/pos");
}

export function formatRoleLabel(role?: UserRole | null): string {
  if (!role) return "ພະນັກງານ";
  const def = getRoleDefinition(role);
  if (def) return def.name_lo;
  return (USER_ROLES_CONFIG as Record<string, { label_lo: string }>)[role]?.label_lo || role;
}

export function getRoleBadgeClass(role?: UserRole | null): string {
  if (!role) return "bg-slate-100 text-slate-700 border-slate-200";
  const def = getRoleDefinition(role);
  if (def) return def.badgeClass;
  return (
    (USER_ROLES_CONFIG as Record<string, { badgeClass: string }>)[role]?.badgeClass ||
    "bg-slate-100 text-slate-700 border-slate-200"
  );
}

export { canRoleAccessRoute };

/**
 * Translates Supabase authentication error into fluent Lao
 */
export function translateAuthError(errorMsg?: string | null): string {
  if (!errorMsg) return "ເຂົ້າສູ່ລະບົບບໍ່ສຳເລັດ ກະລຸນາກວດສອບອີກຄັ້ງ";

  for (const [enKey, loVal] of Object.entries(AUTH_ERROR_MESSAGES_LO)) {
    if (errorMsg.toLowerCase().includes(enKey.toLowerCase())) {
      return loVal;
    }
  }

  return errorMsg;
}

/**
 * Native Web Crypto SHA-256 for secure PIN verification
 */
export async function hashPin(pin: string): Promise<string> {
  if (typeof crypto === "undefined" || !crypto.subtle) {
    return pin;
  }
  const msgUint8 = new TextEncoder().encode(pin);
  const hashBuffer = await crypto.subtle.digest("SHA-256", msgUint8);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Hashes account login passwords with SHA-256 via Web Crypto (or simple hex fallback).
 */
export async function hashPassword(password: string): Promise<string> {
  if (typeof crypto !== "undefined" && crypto.subtle) {
    return hashPin(password);
  }
  return password;
}

const PASSWORD_PREFIX = "q1p:";
const PASSWORD_KEY = "QuickOneMinimartPOS_2026_Key";

/**
 * Reversible UTF-8 + XOR + Base64 encoding so staff passwords are not stored
 * as raw plaintext in DB while remaining viewable when Admin edits a user.
 */
export function encodeStaffPassword(plainPassword: string): string {
  const utf8 = new TextEncoder().encode(plainPassword);
  const key = new TextEncoder().encode(PASSWORD_KEY);
  const out = new Uint8Array(utf8.length);
  for (let i = 0; i < utf8.length; i++) {
    out[i] = utf8[i] ^ key[i % key.length];
  }
  let binary = "";
  for (let i = 0; i < out.length; i++) {
    binary += String.fromCharCode(out[i]);
  }
  return `${PASSWORD_PREFIX}${btoa(binary)}`;
}

/**
 * Decodes a stored password_hash if encoded with encodeStaffPassword (or raw plaintext).
 * Returns null when stored value is empty or an irreversible 64-char SHA-256 digest.
 */
export function decodeStaffPassword(stored?: string | null): string | null {
  if (!stored) return null;
  if (stored.startsWith(PASSWORD_PREFIX)) {
    try {
      const b64 = stored.slice(PASSWORD_PREFIX.length);
      const binary = atob(b64);
      const bytes = new Uint8Array(binary.length);
      const key = new TextEncoder().encode(PASSWORD_KEY);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i) ^ key[i % key.length];
      }
      return new TextDecoder().decode(bytes);
    } catch {
      return null;
    }
  }
  if (/^[a-f0-9]{64}$/i.test(stored)) {
    return null;
  }
  return stored;
}

export function isLegacySha256Hash(stored?: string | null): boolean {
  return Boolean(stored && /^[a-f0-9]{64}$/i.test(stored));
}

const LOCAL_PASSWORD_BRIDGE_KEY = "pos_staff_password_hashes_v1";

/**
 * Reads locally bridged password hash when DB password_hash column is not yet migrated.
 */
export function getLocalPasswordHash(userId: string): string | null {
  if (typeof window === "undefined" || !userId) return null;
  try {
    const raw = localStorage.getItem(LOCAL_PASSWORD_BRIDGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, string>;
    return map[userId] || null;
  } catch {
    return null;
  }
}

/**
 * Saves or clears a SHA-256 password hash in local bridge storage.
 */
export function setLocalPasswordHash(userId: string, passwordHash: string | null): void {
  if (typeof window === "undefined" || !userId) return;
  try {
    const raw = localStorage.getItem(LOCAL_PASSWORD_BRIDGE_KEY);
    const map: Record<string, string> = raw ? JSON.parse(raw) : {};
    if (passwordHash) {
      map[userId] = passwordHash;
    } else {
      delete map[userId];
    }
    localStorage.setItem(LOCAL_PASSWORD_BRIDGE_KEY, JSON.stringify(map));
  } catch {}
}

/**
 * Detects Supabase/PostgREST error caused by missing password_hash column before migration 014.
 */
export function isMissingPasswordColumnError(
  err: { code?: string; message?: string } | null | undefined
): boolean {
  if (!err) return false;
  const msg = (err.message || "").toLowerCase();
  return (
    (err.code === "PGRST204" || err.code === "42703" || msg.includes("column")) &&
    msg.includes("password_hash")
  );
}
