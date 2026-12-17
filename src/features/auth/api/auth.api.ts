// ============================================================================
// Auth API: 100% Database-Backed Authentication & Role Profile Provider
// Zero Hardcoded Accounts - Authenticates Strictly Against public.users
// ============================================================================

import { supabase } from "@/apis/supabase-client";
import {
  AuthUser,
  LoginCredentials,
  PinVerifyResult,
  UserRole,
} from "../types/auth.types";
import {
  translateAuthError,
  hashPin,
  hashPassword,
  decodeStaffPassword,
  getLocalPasswordHash,
} from "../utils/auth.util";
import { DEFAULT_STORE } from "@/features/pos/constants/pos.constants";

const LEGACY_STORE_PATTERN = /ລາວຈະເລີນ|lao\s*chaleun|lao\s*minimart|ດົງໂດກ/i;

function buildAuthUserFromRow(row: any, fallbackEmail?: string): AuthUser {
  const storeInfo = row.stores;
  const rawStoreName = typeof storeInfo?.name_lo === "string" ? storeInfo.name_lo.trim() : "";
  const rawStoreBranch = typeof storeInfo?.address_lo === "string" ? storeInfo.address_lo.trim() : "";
  const isLegacyStore =
    LEGACY_STORE_PATTERN.test(rawStoreName) || LEGACY_STORE_PATTERN.test(rawStoreBranch);

  return {
    id: row.id,
    store_id: row.store_id || DEFAULT_STORE.id,
    username: row.username,
    email: row.email || fallbackEmail || `${row.username}@quickone.com`,
    full_name_lo: row.full_name_lo,
    role: row.role as UserRole,
    is_active: row.is_active !== false,
    store_name_lo: !isLegacyStore && rawStoreName ? rawStoreName : DEFAULT_STORE.name_lo,
    store_branch: !isLegacyStore && rawStoreBranch ? rawStoreBranch : DEFAULT_STORE.branch,
    pin_hash: row.pin_hash,
  };
}

export type SessionSyncResult =
  | { status: "ok"; user: AuthUser }
  | { status: "invalid"; user: null }
  | { status: "offline"; user: null };

async function verifyPinAgainstUsers(
  trimmedPin: string,
  allowedDbRoles: Array<"owner" | "store_manager" | "cashier">,
  storeId?: string,
  actionType: string = "MANAGER_OVERRIDE",
  entityId?: string
): Promise<PinVerifyResult> {
  const pinSha256 = await hashPin(trimmedPin);
  let matchedUsers: any[] = [];
  let queryFailed = false;

  try {
    let query = supabase
      .from("users")
      .select("id, full_name_lo, role, pin_hash, store_id")
      .in("role", allowedDbRoles)
      .eq("is_active", true);

    if (storeId) {
      query = query.eq("store_id", storeId);
    }

    const { data, error } = await query;
    if (error) {
      queryFailed = true;
      console.error("[AuthApi] PIN verification query failed:", error);
    } else if (data) {
      matchedUsers = data;
    }
  } catch (err: any) {
    queryFailed = true;
    console.error("[AuthApi] PIN verification exception:", err);
  }

  // Offline fallback ONLY when network/DB failed
  if (queryFailed && typeof window !== "undefined") {
    try {
      const cached = localStorage.getItem("pos_staff_list_v2");
      if (cached) {
        const parsed = JSON.parse(cached) as any[];
        matchedUsers = parsed.filter(
          (u) =>
            u.is_active !== false &&
            (allowedDbRoles.includes(u.role) || allowedDbRoles.includes("cashier"))
        );
      }
    } catch {}
  }

  for (const m of matchedUsers) {
    const storedPin = m.pin_hash || m.pin;
    if (!storedPin) continue;

    if (storedPin === trimmedPin || storedPin === pinSha256) {
      try {
        await supabase.from("audit_logs").insert({
          store_id: m.store_id || storeId || DEFAULT_STORE.id,
          user_id: m.id,
          role: m.role,
          action_type: actionType,
          entity_type: "PIN_VERIFY",
          entity_id: entityId || m.id,
          before_data: { pin_verified: false },
          after_data: {
            pin_verified: true,
            approved_by: m.full_name_lo,
            timestamp: new Date().toISOString(),
          },
          reason: `${actionType} PIN authorization`,
        });
      } catch (auditErr) {
        console.warn("[AuthApi] Audit log insert warning:", auditErr);
      }

      return {
        valid: true,
        managerId: m.id,
        managerName: m.full_name_lo,
        role: m.role as UserRole,
      };
    }
  }

  if (queryFailed && matchedUsers.length === 0) {
    return { valid: false, error: "ລະບົບກວດສອບ PIN ຜິດພາດ" };
  }

  return {
    valid: false,
    error: allowedDbRoles.includes("cashier")
      ? "ລະຫັດ PIN ບໍ່ຖືກຕ້ອງ ກະລຸນາກວດສອບອີກຄັ້ງ"
      : "ລະຫັດ PIN ຜູ້ຈັດການບໍ່ຖືກຕ້ອງ",
  };
}

export const authApi = {
  /**
   * Logs in a user strictly against Supabase public.users (email or username + password)
   * with Supabase Auth support when configured.
   */
  async login(credentials: LoginCredentials): Promise<AuthUser> {
    const rawInput = credentials.email.trim();
    const password = credentials.password.trim();

    if (!rawInput || !password) {
      throw new Error("ກະລຸນາປ້ອນຊື່ຜູ້ໃຊ້ ຫຼື ອີເມວ ແລະ ລະຫັດຜ່ານ");
    }

    const cleanLower = rawInput.toLowerCase();
    const isEmailInput = cleanLower.includes("@");

    // 1. Query real user record from public.users by email or username
    let dbProfile: any = null;
    let dbLookupFailed = false;

    try {
      const query = isEmailInput
        ? supabase
            .from("users")
            .select("*, stores(*)")
            .ilike("email", cleanLower)
            .maybeSingle()
        : supabase
            .from("users")
            .select("*, stores(*)")
            .ilike("username", cleanLower)
            .maybeSingle();

      const { data, error } = await query;
      if (error) {
        dbLookupFailed = true;
      } else if (data) {
        dbProfile = data;
      }
    } catch {
      dbLookupFailed = true;
    }

    // Offline fallback ONLY when network/DB is unreachable, using synced DB cache (never hardcoded accounts)
    if (!dbProfile && dbLookupFailed && typeof window !== "undefined") {
      try {
        const cached = localStorage.getItem("pos_staff_list_v2");
        if (cached) {
          const parsed = JSON.parse(cached) as any[];
          dbProfile = parsed.find(
            (u) =>
              (isEmailInput && u.email?.toLowerCase() === cleanLower) ||
              (!isEmailInput && u.username?.toLowerCase() === cleanLower)
          );
        }
      } catch {}
    }

    // 2. If user found in public.users, verify strictly against their DB password / auth
    if (dbProfile) {
      if (dbProfile.is_active === false) {
        throw new Error("ບັນຊີຂອງທ່ານຖືກລະງັບການໃຊ້ງານ (Account suspended)");
      }

      const passwordSha256 = await hashPassword(password);
      const storedPasswordHash =
        dbProfile.password_hash || getLocalPasswordHash(dbProfile.id);

      let isVerified = false;

      if (storedPasswordHash) {
        const decoded = decodeStaffPassword(storedPasswordHash);
        if (decoded !== null) {
          isVerified = password === decoded;
        } else {
          isVerified = passwordSha256 === storedPasswordHash;
        }
      } else {
        // Legacy account without password_hash yet: verify via Supabase Auth OR that user's own DB pin_hash
        if (dbProfile.email) {
          try {
            const res = await supabase.auth.signInWithPassword({
              email: dbProfile.email,
              password,
            });
            if (!res.error && res.data?.user) {
              isVerified = true;
            }
          } catch {}
        }

        if (!isVerified && dbProfile.pin_hash) {
          isVerified =
            dbProfile.pin_hash === password ||
            dbProfile.pin_hash === passwordSha256;
        }
      }

      if (!isVerified) {
        throw new Error("ຊື່ຜູ້ໃຊ້ ຫຼື ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ");
      }

      return buildAuthUserFromRow(dbProfile, dbProfile.email);
    }

    // 3. If not yet in public.users and user entered an email, check Supabase Auth and auto-provision
    if (isEmailInput) {
      try {
        const res = await supabase.auth.signInWithPassword({
          email: cleanLower,
          password,
        });

        if (res.error || !res.data?.user) {
          throw new Error(
            translateAuthError(res.error?.message || "ອີເມວ ຫຼື ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ")
          );
        }

        const authUser = res.data.user;
        const { data: existingByAuth } = await supabase
          .from("users")
          .select("*, stores(*)")
          .or(`id.eq.${authUser.id},email.eq.${authUser.email}`)
          .maybeSingle();

        if (existingByAuth) {
          if (existingByAuth.is_active === false) {
            await supabase.auth.signOut();
            throw new Error("ບັນຊີຂອງທ່ານຖືກລະງັບການໃຊ້ງານ (Account suspended)");
          }
          return buildAuthUserFromRow(existingByAuth, authUser.email);
        }

        const { data: defaultStore } = await supabase
          .from("stores")
          .select("id, name_lo, address_lo")
          .limit(1)
          .maybeSingle();

        const passwordSha256 = await hashPassword(password);
        const newRecord: Record<string, any> = {
          id: authUser.id,
          store_id: defaultStore?.id || DEFAULT_STORE.id,
          username:
            (authUser.email?.split("@")[0] || "user") +
            "_" +
            authUser.id.slice(0, 4),
          email: authUser.email,
          full_name_lo:
            authUser.user_metadata?.full_name ||
            authUser.email?.split("@")[0] ||
            "ຜູ້ໃຊ້ງານລະບົບ",
          role: (authUser.user_metadata?.role as UserRole) || "cashier",
          pin_hash: "123456",
          password_hash: passwordSha256,
          is_active: true,
        };

        let insertRes = await supabase
          .from("users")
          .insert(newRecord)
          .select("*, stores(*)")
          .single();

        if (insertRes.error && insertRes.error.message?.includes("password_hash")) {
          const { password_hash: _omit, ...withoutPw } = newRecord;
          insertRes = await supabase
            .from("users")
            .insert(withoutPw)
            .select("*, stores(*)")
            .single();
        }

        if (!insertRes.error && insertRes.data) {
          return buildAuthUserFromRow(insertRes.data, authUser.email);
        }
      } catch (err: any) {
        if (err instanceof Error) throw err;
      }
    }

    throw new Error("ບໍ່ພົບບັນຊີຜູ້ໃຊ້ໃນລະບົບ ຫຼື ລະຫັດຜ່ານບໍ່ຖືກຕ້ອງ");
  },

  /**
   * Fast Touch PIN Login for Cashiers & Staff into POS Terminal
   */
  async loginWithStaffPin(staffId: string, pin: string): Promise<AuthUser> {
    const trimmedPin = pin.trim();
    if (!trimmedPin || trimmedPin.length !== 6) {
      throw new Error("ກະລຸນາປ້ອນລະຫັດ PIN 6 ຕົວເລກ");
    }

    const pinSha256 = await hashPin(trimmedPin);

    let staffUser: any = null;
    try {
      const { data, error } = await supabase
        .from("users")
        .select("*, stores(*)")
        .eq("id", staffId)
        .maybeSingle();

      if (!error && data) {
        staffUser = data;
      }
    } catch (e) {
      console.warn("[AuthApi] Remote fetch staff error:", e);
    }

    if (!staffUser && typeof window !== "undefined") {
      try {
        const cached = localStorage.getItem("pos_staff_list_v2");
        if (cached) {
          const parsed = JSON.parse(cached);
          staffUser = parsed.find((s: any) => s.id === staffId);
        }
      } catch {}
    }

    if (!staffUser) {
      throw new Error("ບໍ່ພົບຂໍ້ມູນພະນັກງານໃນລະບົບ");
    }

    if (staffUser.is_active === false) {
      throw new Error("ບັນຊີພະນັກງານນີ້ຖືກປິດການໃຊ້ງານຊົ່ວຄາວ");
    }

    const isPinValid =
      staffUser.pin_hash === trimmedPin ||
      staffUser.pin_hash === pinSha256 ||
      staffUser.pin === trimmedPin;

    if (!isPinValid) {
      throw new Error("ລະຫັດ PIN ບໍ່ຖືກຕ້ອງ ກະລຸນາກວດສອບອີກຄັ້ງ");
    }

    return buildAuthUserFromRow(staffUser, staffUser.email);
  },

  /**
   * Logs out the user from Supabase Auth and cleans up session.
   */
  async logout(): Promise<void> {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.warn("[AuthApi] Supabase signOut error:", err);
    }
  },

  /**
   * Synchronizes the active user session with live public.users DB state.
   */
  async syncCurrentSessionUser(existingUserId?: string): Promise<SessionSyncResult> {
    try {
      let lookupId = existingUserId;
      let fallbackEmail: string | undefined;

      const { data: sessionData, error: sessionErr } =
        await supabase.auth.getSession();

      if (!sessionErr && sessionData?.session?.user) {
        lookupId = sessionData.session.user.id;
        fallbackEmail = sessionData.session.user.email;
      }

      if (!lookupId) {
        return { status: "invalid", user: null };
      }

      const { data: profile, error: profileErr } = await supabase
        .from("users")
        .select("*, stores(*)")
        .eq("id", lookupId)
        .maybeSingle();

      if (profileErr) {
        return { status: "offline", user: null };
      }

      if (!profile || profile.is_active === false) {
        return { status: "invalid", user: null };
      }

      return {
        status: "ok",
        user: buildAuthUserFromRow(profile, fallbackEmail || profile.email),
      };
    } catch (err) {
      console.warn("[AuthApi] Session check error:", err);
      return { status: "offline", user: null };
    }
  },

  /**
   * Subscribes to Supabase Auth state changes.
   */
  onAuthStateChange(callback: (event: string, session: any) => void) {
    return supabase.auth.onAuthStateChange(callback);
  },

  /**
   * Validates any active staff member PIN (Owner, Manager, Cashier, or Custom Role)
   * for actions allowed across all roles (such as Void / Cancel Bill).
   */
  async verifyAnyRolePin(
    pin: string,
    storeId?: string,
    actionType: string = "VOID_ORDER",
    entityId?: string
  ): Promise<PinVerifyResult> {
    const trimmedPin = pin.trim();
    if (!trimmedPin) {
      return { valid: false, error: "ກະລຸນາປ້ອນລະຫັດ PIN" };
    }

    return verifyPinAgainstUsers(
      trimmedPin,
      ["owner", "store_manager", "cashier"],
      storeId,
      actionType,
      entityId
    );
  },

  /**
   * Validates manager or owner PIN securely using PostgreSQL SECURITY DEFINER RPC (verify_manager_pin)
   * with fallback direct DB check using valid user_role_enum values only.
   */
  async verifyManagerPin(
    pin: string,
    storeId?: string,
    actionType: string = "MANAGER_OVERRIDE",
    entityId?: string
  ): Promise<PinVerifyResult> {
    const trimmedPin = pin.trim();
    if (!trimmedPin) {
      return { valid: false, error: "ກະລຸນາປ້ອນລະຫັດ PIN" };
    }

    if (typeof navigator !== "undefined" && navigator.onLine) {
      try {
        const { data: rpcData, error: rpcErr } = await supabase.rpc(
          "verify_manager_pin",
          {
            p_store_id: storeId || null,
            p_pin: trimmedPin,
          }
        );

        if (!rpcErr && rpcData) {
          if (rpcData.valid) {
            return {
              valid: true,
              managerId: rpcData.approver_id,
              managerName: rpcData.approver_name,
              role: rpcData.approver_role as UserRole,
            };
          }
          return {
            valid: false,
            error: rpcData.error || "ລະຫັດ PIN ຜູ້ຈັດການບໍ່ຖືກຕ້ອງ",
          };
        }
      } catch (rpcEx) {
        console.warn("[AuthApi] Remote verify_manager_pin RPC warning, checking fallback:", rpcEx);
      }
    }

    return verifyPinAgainstUsers(
      trimmedPin,
      ["owner", "store_manager"],
      storeId,
      actionType,
      entityId
    );
  },
};
