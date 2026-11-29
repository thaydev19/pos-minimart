// ============================================================================
// Auth Store: Persistent State Management for Real Session & Manager PIN
// Supports Offline POS Graceful Fallback & Fast Hydration
// ============================================================================

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { AuthUser, LoginCredentials } from "../types/auth.types";
import { authApi } from "../api/auth.api";
import { AUTH_STORAGE_KEY } from "../constants/auth.constants";

interface AuthState {
  user: AuthUser | null;
  isLoading: boolean;
  isInitialized: boolean;
  isPinModalOpen: boolean;
  pinReason: string;
  onPinSuccessCallback: (() => void) | null;

  // Actions
  initAuth: () => Promise<AuthUser | null>;
  login: (credentials: LoginCredentials) => Promise<AuthUser>;
  loginWithPin: (staffId: string, pin: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
  setUser: (user: AuthUser | null) => void;
  requireManagerPin: (reason: string, callback: () => void) => void;
  closePinModal: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      user: null,
      isLoading: false,
      isInitialized: false,
      isPinModalOpen: false,
      pinReason: "",
      onPinSuccessCallback: null,

      initAuth: async () => {
        // Fast path: if already have user in persisted state, unblock UI immediately
        const currentUser = get().user;
        if (currentUser) {
          set({ isInitialized: true, isLoading: false });
        }

        // Verify with live public.users / Supabase session in background when online
        if (typeof window !== "undefined" && navigator.onLine) {
          try {
            const syncRes = await authApi.syncCurrentSessionUser(currentUser?.id);
            if (syncRes.status === "ok") {
              set({ user: syncRes.user, isInitialized: true, isLoading: false });
              return syncRes.user;
            }
            if (syncRes.status === "invalid") {
              set({ user: null, isInitialized: true, isLoading: false });
              return null;
            }
          } catch {
            // Keep persisted user when network lookup fails
          }
        }

        set({ isInitialized: true, isLoading: false });
        return currentUser;
      },

      login: async (credentials: LoginCredentials) => {
        set({ isLoading: true });
        try {
          const authUser = await authApi.login(credentials);
          set({ user: authUser, isInitialized: true, isLoading: false });
          return authUser;
        } catch (err) {
          set({ isLoading: false });
          throw err;
        }
      },

      loginWithPin: async (staffId: string, pin: string) => {
        set({ isLoading: true });
        try {
          const authUser = await authApi.loginWithStaffPin(staffId, pin);
          set({ user: authUser, isInitialized: true, isLoading: false });
          return authUser;
        } catch (err) {
          set({ isLoading: false });
          throw err;
        }
      },

      logout: async () => {
        set({ isLoading: true });
        try {
          await authApi.logout();
        } finally {
          set({ user: null, isInitialized: true, isLoading: false });
        }
      },

      setUser: (user: AuthUser | null) => {
        set({ user });
      },

      requireManagerPin: (reason: string, callback: () => void) => {
        set({
          isPinModalOpen: true,
          pinReason: reason,
          onPinSuccessCallback: callback,
        });
      },

      closePinModal: () => {
        set({
          isPinModalOpen: false,
          pinReason: "",
          onPinSuccessCallback: null,
        });
      },
    }),
    {
      name: AUTH_STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ user: state.user }),
    }
  )
);
