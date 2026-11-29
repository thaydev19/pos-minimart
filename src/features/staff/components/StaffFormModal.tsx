"use client";

// ============================================================================
// StaffFormModal: Horizontal 2-Column Layout Modal for Adding & Editing Staff
// Column 1: Basic Profile & PIN | Column 2: Rich Role & Permission Selector
// ============================================================================

import React, { useState } from "react";
import {
  UserPlus,
  UserCheck,
  X,
  Shield,
  KeyRound,
  CheckCircle2,
  RefreshCw,
  Crown,
  ShoppingCart,
  Lock,
  Mail,
  User,
  Save,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
} from "lucide-react";
import {
  StaffUser,
  StaffRole,
  CreateStaffInput,
  UpdateStaffInput,
  STAFF_ROLES_CONFIG,
} from "../types/staff.types";
import { triggerHapticFeedback } from "@/utils/haptics";
import { useRolePermissionsStore } from "@/features/auth/stores/rolePermissions.store";

interface StaffFormModalProps {
  staff?: StaffUser | null;
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: CreateStaffInput | { id: string; input: UpdateStaffInput }) => Promise<void>;
}

export function StaffFormModal({
  staff,
  isOpen,
  onClose,
  onSubmit,
}: StaffFormModalProps) {
  const isEdit = Boolean(staff);
  const initialPin =
    staff?.pin ||
    (staff?.pin_hash && staff.pin_hash.length === 6 ? staff.pin_hash : "123456");
  const initialPassword =
    staff?.password ?? (staff && !staff.has_password ? initialPin : "");
  const isLegacyUnreadablePassword = Boolean(
    isEdit && staff?.has_password && !staff?.password
  );

  const [fullName, setFullName] = useState(staff?.full_name_lo || "");
  const [username, setUsername] = useState(staff?.username || "");
  const [email, setEmail] = useState(staff?.email || "");
  const [emailTouched, setEmailTouched] = useState(Boolean(staff?.email));
  const [role, setRole] = useState<StaffRole>(staff?.role || "cashier");
  const [password, setPassword] = useState(isEdit ? initialPassword : "");
  const [showPassword, setShowPassword] = useState(isEdit);
  const [pin, setPin] = useState(isEdit ? initialPin : "123456");
  const [showPin, setShowPin] = useState(true);
  const [isActive, setIsActive] = useState(staff ? staff.is_active : true);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const roles = useRolePermissionsStore((s) => s.roles);

  if (!isOpen) return null;

  const handleGenerateRandomPin = () => {
    triggerHapticFeedback(15);
    const random = Math.floor(100000 + Math.random() * 900000).toString();
    setPin(random);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fullName.trim()) {
      setError("ກະລຸນາປ້ອນຊື່ ແລະ ນາມສະກຸນ (Full Name)");
      return;
    }

    if (!username.trim()) {
      setError("ກະລຸນາປ້ອນຊື່ເຂົ້າໃຊ້ງານ (Username)");
      return;
    }

    if (!isEdit && (!password.trim() || password.trim().length < 6)) {
      setError("ກະລຸນາກຳນົດລະຫັດຜ່ານ (Password) ຢ່າງໜ້ອຍ 6 ຕົວອັກສອນ");
      return;
    }

    if (isEdit && password.trim() && password.trim().length < 6) {
      setError("ລະຫັດຜ່ານໃໝ່ (Password) ຕ້ອງມີຢ່າງໜ້ອຍ 6 ຕົວອັກສອນ");
      return;
    }

    if (!pin || pin.trim().length !== 6 || !/^\d+$/.test(pin)) {
      setError("ກະລຸນາກຳນົດລະຫັດ PIN 6 ຕົວເລກ");
      return;
    }

    const cleanUsername = username.trim().toLowerCase();
    const resolvedEmail = email.trim() || `${cleanUsername}@quickone.com`;

    setIsSubmitting(true);
    try {
      if (isEdit && staff) {
        const shouldUpdatePassword =
          Boolean(password.trim()) && password.trim() !== initialPassword;
        await onSubmit({
          id: staff.id,
          input: {
            full_name_lo: fullName.trim(),
            username: cleanUsername,
            email: resolvedEmail,
            role,
            is_active: isActive,
            ...(shouldUpdatePassword ? { password: password.trim() } : {}),
            pin: pin.trim(),
          },
        });
      } else {
        await onSubmit({
          full_name_lo: fullName.trim(),
          username: cleanUsername,
          email: resolvedEmail,
          role,
          is_active: isActive,
          password: password.trim(),
          pin: pin.trim() || "123456",
        });
      }
      onClose();
    } catch (err: any) {
      setError(err.message || "ບັນທຶກຂໍ້ມູນບໍ່ສຳເລັດ");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-5 select-none">
      {/* Horizontal Modal Container (max-w-4xl) */}
      <div className="relative flex flex-col w-full max-w-4xl max-h-[92vh] rounded-3xl bg-white shadow-2xl border border-zinc-200/90 overflow-hidden">
        {/* Form Container */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          {/* 1. Header Bar */}
          <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-3.5 bg-slate-50/60 shrink-0">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
                {isEdit ? <UserCheck className="h-4.5 w-4.5" /> : <UserPlus className="h-4.5 w-4.5" />}
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight">
                  {isEdit ? "ແກ້ໄຂຂໍ້ມູນພະນັກງານ (Edit Staff)" : "ເພີ່ມພະນັກງານໃໝ່ (New Staff)"}
                </h3>
                <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                  {isEdit
                    ? `ບັນຊີ: @${staff?.username} • ກຳນົດສິດ, ລະຫັດຜ່ານ ແລະ PIN`
                    : "ສ້າງບັນຊີຜູ້ໃຊ້ງານ, ກຳນົດສິດ, ລະຫັດຜ່ານ ແລະ PIN"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 transition-colors cursor-pointer disabled:opacity-50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Error Banner */}
          {error && (
            <div className="mx-5 mt-3 flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-2.5 text-xs text-rose-700 font-semibold shrink-0">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-500 mt-0.5" />
              <div className="flex-1 leading-snug">{error}</div>
            </div>
          )}

          {/* 2. Horizontal 2-Column Body Content */}
          <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-5 overflow-y-auto overscroll-contain touch-pan-y flex-1 min-h-0">
            {/* -------------------------------------------------------------- */}
            {/* LEFT COLUMN: BASIC INFORMATION, PASSWORD & PIN                 */}
            {/* -------------------------------------------------------------- */}
            <div className="space-y-3">
              <div className="text-[11px] font-extrabold text-slate-800 uppercase tracking-wider pb-1 border-b border-slate-100 flex items-center gap-1.5">
                <User className="h-3.5 w-3.5 text-emerald-600" />
                <span>ຂໍ້ມູນພື້ນຖານ (Basic Profile)</span>
              </div>

              {/* Full Name */}
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700 block">
                  ຊື່ ແລະ ນາມສະກຸນ (ພາສາລາວ) <span className="text-rose-500">*</span>
                </label>
                <div className="relative flex items-center">
                  <User className="absolute left-3 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="ຕົວຢ່າງ: ສົມພອນ ໄຊຍະວົງ"
                    className="h-9.5 w-full rounded-xl border border-slate-200 bg-white pl-9.5 pr-3 text-xs font-semibold text-slate-900 outline-none transition-all focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/10 placeholder:text-slate-300"
                  />
                </div>
              </div>

              {/* Username & Email Sub-grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {/* Username */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 block">
                    ຊື່ເຂົ້າໃຊ້ງານ (Username) <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative flex items-center">
                    <span className="absolute left-3 text-xs font-bold text-slate-400">@</span>
                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) => {
                        const nextUser = e.target.value.toLowerCase().replace(/\s+/g, "");
                        setUsername(nextUser);
                        if (!isEdit && !emailTouched) {
                          setEmail(nextUser ? `${nextUser}@quickone.com` : "");
                        }
                      }}
                      placeholder="somphone"
                      className="h-9.5 w-full rounded-xl border border-slate-200 bg-white pl-7.5 pr-3 text-xs font-mono font-bold text-slate-900 outline-none transition-all focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/10 placeholder:text-slate-300"
                    />
                  </div>
                </div>

                {/* Email */}
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 block">
                    ອີເມວ (Email)
                  </label>
                  <div className="relative flex items-center">
                    <Mail className="absolute left-3 h-4 w-4 text-slate-400" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmailTouched(true);
                        setEmail(e.target.value);
                      }}
                      placeholder="username@quickone.com"
                      className="h-9.5 w-full rounded-xl border border-slate-200 bg-white pl-9.5 pr-3 text-xs font-medium text-slate-900 outline-none transition-all focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/10 placeholder:text-slate-300"
                    />
                  </div>
                </div>
              </div>

              {/* Compact Security Card: Password & 6-Digit PIN */}
              <div className="p-3 rounded-2xl border border-zinc-200/90 bg-slate-50/70 space-y-2.5">
                {/* Account Login Password */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                      <Lock className="h-3.5 w-3.5 text-emerald-600" />
                      <span>
                        ລະຫັດຜ່ານ (Password){" "}
                        {!isEdit && <span className="text-rose-500">*</span>}
                      </span>
                    </div>
                    {isEdit && staff?.has_password && staff?.password && (
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                        ຕັ້ງຄ່າແລ້ວ
                      </span>
                    )}
                    {isEdit && !staff?.has_password && (
                      <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                        ໃຊ້ PIN ແທນຊົ່ວຄາວ
                      </span>
                    )}
                    {isLegacyUnreadablePassword && (
                      <span className="text-[10px] font-bold text-slate-600 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-full">
                        ເຂົ້າລະຫັດທາງດຽວ
                      </span>
                    )}
                  </div>

                  <div className="relative flex items-center">
                    <Lock className="absolute left-3 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type={showPassword ? "text" : "password"}
                      required={!isEdit}
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        isLegacyUnreadablePassword
                          ? "ພິມລະຫັດໃໝ່ເພື່ອປ່ຽນ ແລະ ສະແດງຄັ້ງຕໍ່ໄປ"
                          : isEdit
                          ? "ປ້ອນລະຫັດຜ່ານ (ຢ່າງໜ້ອຍ 6 ຕົວ)"
                          : "ຕັ້ງລະຫັດຜ່ານຢ່າງໜ້ອຍ 6 ຕົວອັກສອນ"
                      }
                      className="h-9.5 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-xs font-semibold text-slate-900 outline-none transition-all focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/10 placeholder:text-slate-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 p-1 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                      title={showPassword ? "ເຊື່ອງລະຫັດຜ່ານ" : "ເບິ່ງລະຫັດຜ່ານ"}
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Touch 6-Digit PIN */}
                <div className="space-y-1 pt-1 border-t border-slate-200/70">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                      <KeyRound className="h-3.5 w-3.5 text-emerald-600" />
                      <span>
                        ລະຫັດ PIN 6 ຕົວເລກ (POS){" "}
                        {!isEdit && <span className="text-rose-500">*</span>}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleGenerateRandomPin}
                      className="flex items-center gap-1 text-[11px] font-bold text-emerald-600 hover:text-emerald-700 transition-colors cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>ສຸ່ມ PIN</span>
                    </button>
                  </div>

                  <div className="relative flex items-center">
                    <KeyRound className="absolute left-3 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type={showPin ? "text" : "password"}
                      maxLength={6}
                      value={pin}
                      onChange={(e) => {
                        const val = e.target.value.replace(/\D/g, "").slice(0, 6);
                        setPin(val);
                      }}
                      placeholder="123456"
                      className="h-9.5 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-9 text-sm font-mono font-bold tracking-widest text-slate-900 outline-none transition-all focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/10 placeholder:text-slate-400"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPin((prev) => !prev)}
                      className="absolute right-2.5 p-1 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                      title={showPin ? "ເຊື່ອງລະຫັດ PIN (Hide PIN)" : "ເບິ່ງລະຫັດ PIN (Show PIN)"}
                    >
                      {showPin ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* -------------------------------------------------------------- */}
            {/* RIGHT COLUMN: ROLE & PERMISSION SELECTION                      */}
            {/* -------------------------------------------------------------- */}
            <div className="space-y-2.5">
              <div className="text-[11px] font-extrabold text-slate-800 uppercase tracking-wider pb-1 border-b border-slate-100 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Shield className="h-3.5 w-3.5 text-emerald-600" />
                  <span>ກຳນົດສິດການໃຊ້ງານ (Role & Permissions) <span className="text-rose-500">*</span></span>
                </div>
              </div>

              {/* Role Cards List */}
              <div className="space-y-2">
                {roles.map((cfg) => {
                  const r = cfg.id as StaffRole;
                  const isSelected = role === r;

                  return (
                    <div
                      key={r}
                      onClick={() => {
                        triggerHapticFeedback(15);
                        setRole(r);
                      }}
                      className={`relative flex items-start gap-3 p-3 rounded-2xl border-2 transition-all cursor-pointer ${
                        isSelected
                          ? "border-emerald-600 bg-emerald-50/40 shadow-xs"
                          : "border-slate-200/90 bg-white hover:border-slate-300 hover:bg-slate-50/60 shadow-2xs"
                      }`}
                    >
                      {/* Radio Selector */}
                      <div className="pt-0.5 shrink-0">
                        <div
                          className={`flex h-4.5 w-4.5 items-center justify-center rounded-full border-2 transition-colors ${
                            isSelected
                              ? "border-emerald-600 bg-emerald-600"
                              : "border-slate-300 bg-white"
                          }`}
                        >
                          {isSelected && <div className="h-1.5 w-1.5 rounded-full bg-white" />}
                        </div>
                      </div>

                      {/* Content */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <div className="flex items-center gap-2 min-w-0">
                            {cfg.baseRole === "owner" && <Crown className="h-3.5 w-3.5 text-purple-600 shrink-0" />}
                            {cfg.baseRole === "store_manager" && <UserCheck className="h-3.5 w-3.5 text-blue-600 shrink-0" />}
                            {cfg.baseRole === "cashier" && <ShoppingCart className="h-3.5 w-3.5 text-emerald-600 shrink-0" />}
                            <span className="text-xs font-bold text-slate-900 truncate">
                              {cfg.name_lo}
                            </span>
                          </div>

                          <span
                            className={`rounded-full px-2 py-0.5 text-[9.5px] font-bold border shrink-0 ${cfg.badgeClass}`}
                          >
                            {cfg.name_en}
                          </span>
                        </div>

                        <p className="text-[11px] text-slate-500 leading-snug line-clamp-2">
                          {cfg.description_lo || `${cfg.allowedMenus.length} ເມນູທີ່ອະນຸຍາດ`}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 3. Bottom Footer Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 bg-slate-50/60 px-5 py-3 shrink-0">
            {/* Compact Account Active Toggle */}
            <label className="inline-flex items-center gap-2.5 cursor-pointer">
              <span className="relative inline-flex items-center">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="sr-only peer"
                />
                <span className="w-9.5 h-5 bg-slate-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></span>
              </span>
              <span className="text-xs font-bold text-slate-700">
                ສະຖານະ:{" "}
                <span className={isActive ? "text-emerald-600" : "text-slate-400"}>
                  {isActive ? "ເປີດໃຊ້ງານ" : "ປິດໃຊ້ງານ"}
                </span>
              </span>
            </label>

            <div className="flex items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 active:scale-95 transition-all cursor-pointer shadow-2xs disabled:opacity-50"
              >
                ຍົກເລີກ (Cancel)
              </button>

              <button
                type="submit"
                disabled={isSubmitting}
                className="flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>ກຳລັງບັນທຶກ...</span>
                  </>
                ) : (
                  <>
                    <Save className="h-3.5 w-3.5" />
                    <span>{isEdit ? "ອັບເດດຂໍ້ມູນ (Update)" : "ບັນທຶກພະນັກງານ (Create)"}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
