"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  Shield,
  Check,
  Lock,
  AlertCircle,
  Save,
  Eye,
  EyeOff,
} from "lucide-react";
import {
  APP_MENU_DEFINITIONS,
  ALL_MENU_HREFS,
  ROLE_BADGE_PALETTES,
  RoleDefinition,
} from "@/features/auth/constants/role-permissions.constants";
import { useRolePermissionsStore } from "@/features/auth/stores/rolePermissions.store";

interface RoleFormModalProps {
  isOpen: boolean;
  role?: RoleDefinition | null;
  onClose: () => void;
  onSaved?: (savedRole: RoleDefinition) => void;
}

const BASE_ROLE_OPTIONS: Array<{
  value: "owner" | "store_manager" | "cashier";
  label_lo: string;
  desc_lo: string;
}> = [
  {
    value: "cashier",
    label_lo: "ພະນັກງານຂາຍ (Cashier)",
    desc_lo: "ສິດພື້ນຖານສຳລັບພະນັກງານໜ້າຮ້ານ",
  },
  {
    value: "store_manager",
    label_lo: "ຜູ້ຈັດການ (Manager)",
    desc_lo: "ສິດລະດັບຄຸ້ມຄອງຮ້ານ ແລະ ສາງສິນຄ້າ",
  },
  {
    value: "owner",
    label_lo: "ເຈົ້າຂອງຮ້ານ (Admin)",
    desc_lo: "ສິດສູງສຸດໃນການຄຸ້ມຄອງລະບົບ",
  },
];

export function RoleFormModal({
  isOpen,
  role,
  onClose,
  onSaved,
}: RoleFormModalProps) {
  const { addRole, updateRole } = useRolePermissionsStore();
  const isEditing = !!role;
  const isOwnerSystem = role?.id === "owner";

  const [nameLo, setNameLo] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [descriptionLo, setDescriptionLo] = useState("");
  const [baseRole, setBaseRole] = useState<"owner" | "store_manager" | "cashier">("cashier");
  const [badgeClass, setBadgeClass] = useState(ROLE_BADGE_PALETTES[3].badgeClass);
  const [allowedMenus, setAllowedMenus] = useState<string[]>(["/pos", "/orders"]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);

    if (role) {
      setNameLo(role.name_lo);
      setNameEn(role.name_en);
      setDescriptionLo(role.description_lo || "");
      setBaseRole(role.baseRole || "cashier");
      setBadgeClass(role.badgeClass || ROLE_BADGE_PALETTES[2].badgeClass);
      setAllowedMenus(role.allowedMenus || []);
    } else {
      setNameLo("");
      setNameEn("");
      setDescriptionLo("");
      setBaseRole("cashier");
      setBadgeClass(ROLE_BADGE_PALETTES[3].badgeClass);
      setAllowedMenus(["/pos", "/orders"]);
    }
  }, [isOpen, role]);

  if (!isOpen) return null;

  const toggleMenu = (href: string) => {
    if (isOwnerSystem && href === "/staff") {
      return;
    }
    setAllowedMenus((prev) =>
      prev.includes(href) ? prev.filter((item) => item !== href) : [...prev, href]
    );
  };

  const handleSelectAll = () => {
    setAllowedMenus([...ALL_MENU_HREFS]);
  };

  const handleClearAll = () => {
    if (isOwnerSystem) {
      setAllowedMenus(["/staff"]);
    } else {
      setAllowedMenus([]);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!nameLo.trim()) {
      setError("ກະລຸນາປ້ອນຊື່ Role (ພາສາລາວ)");
      return;
    }
    if (allowedMenus.length === 0) {
      setError("ກະລຸນາເລືອກຢ່າງໜ້ອຍ 1 ເມນູທີ່ Role ນີ້ສາມາດເຂົ້າເຖິງໄດ້");
      return;
    }

    if (isEditing && role) {
      updateRole(role.id, {
        name_lo: nameLo.trim(),
        name_en: nameEn.trim() || role.name_en,
        description_lo: descriptionLo.trim(),
        baseRole: role.isSystem ? role.baseRole : baseRole,
        badgeClass,
        allowedMenus,
      });
      const updated = useRolePermissionsStore
        .getState()
        .roles.find((r) => r.id === role.id);
      if (updated && onSaved) onSaved(updated);
    } else {
      const created = addRole({
        name_lo: nameLo.trim(),
        name_en: nameEn.trim() || nameLo.trim(),
        description_lo: descriptionLo.trim(),
        baseRole,
        badgeClass,
        allowedMenus,
      });
      if (onSaved) onSaved(created);
    }

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800">
                {isEditing ? `ແກ້ໄຂ Role: ${role?.name_lo}` : "ເພີ່ມ Role & ກຳນົດສິດເມນູໃໝ່"}
              </h2>
              <p className="text-xs text-slate-500">
                ກຳນົດວ່າ Role ນີ້ສາມາດເຫັນ ແລະ ເຂົ້າໃຊ້ເມນູໃດແດ່ໃນ Sidebar
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-700 font-semibold">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Basic Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                ຊື່ Role (ພາສາລາວ) <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={nameLo}
                onChange={(e) => setNameLo(e.target.value)}
                placeholder="ຕົວຢ່າງ: ພະນັກງານສາງ (Stock)"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm text-slate-800 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                ຊື່ Role (English)
              </label>
              <input
                type="text"
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                placeholder="e.g. Stock Supervisor"
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm text-slate-800 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              ຄຳອະທິບາຍໜ້າທີ່
            </label>
            <input
              type="text"
              value={descriptionLo}
              onChange={(e) => setDescriptionLo(e.target.value)}
              placeholder="ອະທິບາຍສິດ ແລະ ໜ້າທີ່ຂອງ Role ນີ້..."
              className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm text-slate-800 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15"
            />
          </div>

          {/* Base Role & Color Palette */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                ລະດັບພື້ນຖານ (Base Role DB)
              </label>
              <select
                value={baseRole}
                disabled={Boolean(role?.isSystem)}
                onChange={(e) =>
                  setBaseRole(e.target.value as "owner" | "store_manager" | "cashier")
                }
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm text-slate-800 bg-white focus:outline-none focus:border-emerald-500 disabled:bg-slate-100 disabled:text-slate-500"
              >
                {BASE_ROLE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label_lo}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                ສີປ້າຍ Badge
              </label>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {ROLE_BADGE_PALETTES.map((palette) => {
                  const selected = badgeClass === palette.badgeClass;
                  return (
                    <button
                      key={palette.id}
                      type="button"
                      onClick={() => setBadgeClass(palette.badgeClass)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all cursor-pointer flex items-center gap-1 ${palette.badgeClass} ${
                        selected ? "ring-2 ring-emerald-500 ring-offset-1" : "opacity-75 hover:opacity-100"
                      }`}
                    >
                      {selected && <Check className="h-3 w-3" />}
                      <span>{palette.id}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Sidebar Menu Permissions */}
          <div className="border-t border-slate-100 pt-4">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                  ສິດການເຂົ້າເຖິງ ແລະ ສະແດງເມນູໃນ Sidebar ({allowedMenus.length}/{APP_MENU_DEFINITIONS.length})
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  ເມນູທີ່ປິດໄວ້ຈະຖືກເຊື່ອງອອກຈາກ Sidebar ແລະ ບໍ່ສາມາດເຂົ້າໃຊ້ໄດ້
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleSelectAll}
                  className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-bold hover:bg-emerald-100 transition-colors cursor-pointer"
                >
                  ເປີດທັງໝົດ
                </button>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-bold hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  ປິດທັງໝົດ
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {APP_MENU_DEFINITIONS.map((menu) => {
                const isAllowed = allowedMenus.includes(menu.href);
                const isLocked = isOwnerSystem && menu.href === "/staff";

                return (
                  <button
                    key={menu.href}
                    type="button"
                    disabled={isLocked}
                    onClick={() => toggleMenu(menu.href)}
                    className={`p-3 rounded-xl border text-left transition-all flex items-start justify-between gap-2.5 cursor-pointer ${
                      isAllowed
                        ? "border-emerald-400 bg-emerald-50/50 shadow-xs"
                        : "border-slate-200 bg-white hover:border-slate-300 opacity-80"
                    } ${isLocked ? "cursor-not-allowed opacity-90" : ""}`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-slate-800 truncate">
                          {menu.name_lo}
                        </span>
                        {isLocked && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-purple-100 text-purple-700 text-[9px] font-bold">
                            <Lock className="h-2.5 w-2.5" />
                            ຫຼັກ
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                        {menu.description_lo}
                      </p>
                      <span className="inline-block text-[10px] font-mono text-slate-400 mt-1">
                        {menu.href}
                      </span>
                    </div>

                    <div
                      className={`shrink-0 h-6 px-2 rounded-full flex items-center gap-1 text-[10px] font-bold ${
                        isAllowed
                          ? "bg-emerald-600 text-white"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {isAllowed ? (
                        <>
                          <Eye className="h-3 w-3" />
                          <span>ສະແດງ</span>
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3 w-3" />
                          <span>ເຊື່ອງ</span>
                        </>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Footer */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 h-10 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              ຍົກເລີກ
            </button>
            <button
              type="submit"
              className="px-5 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="h-4 w-4" />
              <span>{isEditing ? "ບັນທຶກການແກ້ໄຂ" : "ສ້າງ Role ໃໝ່"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
