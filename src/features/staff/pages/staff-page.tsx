"use client";

// ============================================================================
// StaffPage: Enterprise Staff & Role-Based Access Control Management
// 100% Consistent with ProductsPage, CategoriesPage, and InventoryPage Architecture
// ============================================================================

import React, { useState, useMemo } from "react";
import {
  Users,
  Plus,
  Shield,
  Search,
  UserCheck,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  Pencil,
  Trash2,
  Lock,
  Eye,
  EyeOff,
  RotateCcw,
} from "lucide-react";
import {
  useStaffList,
  useCreateStaff,
  useUpdateStaff,
  useUpdateStaffPin,
  useToggleStaffStatus,
  useDeleteStaff,
} from "../hooks/useStaff";
import { StaffUser, CreateStaffInput, UpdateStaffInput } from "../types/staff.types";
import { StaffTable } from "../components/StaffTable";
import { StaffFormModal } from "../components/StaffFormModal";
import { StaffPinModal } from "../components/StaffPinModal";
import { RoleFormModal } from "../components/RoleFormModal";
import { triggerHapticFeedback } from "@/utils/haptics";
import { HeaderRefreshButton } from "@/components/HeaderRefreshButton";
import { staffApi } from "../api/staff.api";
import {
  APP_MENU_DEFINITIONS,
  RoleDefinition,
} from "@/features/auth/constants/role-permissions.constants";
import {
  useRolePermissionsStore,
  getRoleDefinition,
} from "@/features/auth/stores/rolePermissions.store";

export function StaffPage() {
  const {
    data: staffList = [],
    isLoading,
    isError,
    error: staffLoadError,
    refetch,
  } = useStaffList();

  const createMutation = useCreateStaff();
  const updateMutation = useUpdateStaff();
  const updatePinMutation = useUpdateStaffPin();
  const toggleStatusMutation = useToggleStaffStatus();
  const deleteMutation = useDeleteStaff();
  const { roles, deleteRole, resetToDefaults } = useRolePermissionsStore();

  // Active Tab: Staff Accounts vs Role & Menu Permissions
  const [activeTab, setActiveTab] = useState<"staff" | "roles">("staff");

  // Search & Filter State
  const [searchTerm, setSearchTerm] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");

  // Modal State
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffUser | null>(null);
  const [pinEditingStaff, setPinEditingStaff] = useState<StaffUser | null>(null);
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleDefinition | null>(null);

  // Toast feedback
  const [toast, setToast] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const showToast = (text: string, type: "success" | "error" = "success") => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3500);
  };

  // Filtered staff list
  const filteredStaff = useMemo(() => {
    return staffList.filter((staff) => {
      const matchSearch =
        staff.full_name_lo.toLowerCase().includes(searchTerm.toLowerCase()) ||
        staff.username.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (staff.email && staff.email.toLowerCase().includes(searchTerm.toLowerCase()));

      const matchRole = roleFilter === "all" || staff.role === roleFilter;

      return matchSearch && matchRole;
    });
  }, [staffList, searchTerm, roleFilter]);

  // Statistics
  const stats = useMemo(() => {
    const total = staffList.length;
    const active = staffList.filter((s) => s.is_active).length;
    const managers = staffList.filter((s) => {
      const baseRole = getRoleDefinition(s.role)?.baseRole || s.role;
      return baseRole === "owner" || baseRole === "store_manager";
    }).length;
    const cashiers = staffList.filter((s) => {
      const baseRole = getRoleDefinition(s.role)?.baseRole || s.role;
      return baseRole === "cashier";
    }).length;
    return { total, active, managers, cashiers };
  }, [staffList, roles]);

  // Handlers
  const handleOpenCreateModal = () => {
    triggerHapticFeedback(20);
    setEditingStaff(null);
    setIsFormModalOpen(true);
  };

  const handleOpenEditModal = (staff: StaffUser) => {
    triggerHapticFeedback(20);
    setEditingStaff(staff);
    setIsFormModalOpen(true);
  };

  const handleOpenPinModal = (staff: StaffUser) => {
    triggerHapticFeedback(20);
    setPinEditingStaff(staff);
  };

  const handleFormSubmit = async (
    data: CreateStaffInput | { id: string; input: UpdateStaffInput }
  ) => {
    if ("id" in data) {
      await updateMutation.mutateAsync({ id: data.id, input: data.input });
      showToast("ອັບເດດຂໍ້ມູນພະນັກງານສຳເລັດແລ້ວ");
    } else {
      await createMutation.mutateAsync(data);
      showToast("ເພີ່ມພະນັກງານໃໝ່ສຳເລັດແລ້ວ");
    }
  };

  const handleSavePin = async (staffId: string, newPin: string) => {
    await updatePinMutation.mutateAsync({ id: staffId, pin: newPin });
    showToast("ປ່ຽນລະຫັດ PIN ໃໝ່ສຳເລັດແລ້ວ");
  };

  const handleToggleStatus = async (staff: StaffUser) => {
    triggerHapticFeedback(30);
    try {
      await toggleStatusMutation.mutateAsync({
        id: staff.id,
        isActive: !staff.is_active,
      });
      showToast(
        !staff.is_active
          ? `ເປີດການໃຊ້ງານ ${staff.full_name_lo} ແລ້ວ`
          : `ປິດການໃຊ້ງານ ${staff.full_name_lo} ແລ້ວ`
      );
    } catch (err: any) {
      showToast(err.message || "ປ່ຽນສະຖານະບໍ່ສຳເລັດ", "error");
    }
  };

  const handleDeleteStaff = async (staff: StaffUser) => {
    triggerHapticFeedback(40);
    const confirmed = window.confirm(
      `ທ່ານແນ່ໃຈບໍ່ວ່າຕ້ອງການລຶບພະນັກງານ "${staff.full_name_lo}" (@${staff.username}) ອອກຈາກລະບົບ?`
    );
    if (!confirmed) return;

    try {
      const res = await deleteMutation.mutateAsync(staff.id);
      if (res?.action === "deactivated") {
        showToast(
          `ພະນັກງານ ${staff.full_name_lo} ມີປະຫວັດການຂາຍ — ລະບົບໄດ້ປິດການໃຊ້ງານແທນການລຶບ`
        );
      } else {
        showToast(`ລຶບພະນັກງານ ${staff.full_name_lo} ສຳເລັດແລ້ວ`);
      }
    } catch (err: any) {
      showToast(err.message || "ລຶບພະນັກງານບໍ່ສຳເລັດ", "error");
    }
  };

  const roleFilterTabs = useMemo(
    () => [
      { key: "all", label: "ທັງໝົດ" },
      ...roles.map((r) => ({ key: r.id, label: r.name_lo })),
    ],
    [roles]
  );

  const handleOpenCreateRoleModal = () => {
    triggerHapticFeedback(20);
    setEditingRole(null);
    setIsRoleModalOpen(true);
  };

  const handleOpenEditRoleModal = (role: RoleDefinition) => {
    triggerHapticFeedback(20);
    setEditingRole(role);
    setIsRoleModalOpen(true);
  };

  const handleDeleteRole = (role: RoleDefinition) => {
    if (role.isSystem) return;
    const ok = window.confirm(
      `ທ່ານຕ້ອງການລຶບ Role "${role.name_lo}" ແທ້ບໍ່? ພະນັກງານທີ່ໃຊ້ Role ນີ້ຈະຖືກປັບກັບຄືນສູ່ສິດພື້ນຖານ.`
    );
    if (!ok) return;
    deleteRole(role.id);
    if (roleFilter === role.id) {
      setRoleFilter("all");
    }
    showToast(`ລຶບ Role "${role.name_lo}" ສຳເລັດແລ້ວ`);
  };

  const handleResetRoles = () => {
    const ok = window.confirm(
      "ທ່ານຕ້ອງການຄືນຄ່າສິດ Role ທັງໝົດກັບເປັນຄ່າເລີ່ມຕົ້ນ (Admin/Manager ເຫັນທຸກເມນູ, Cashier ເຫັນສະເພາະ POS & ປະຫວັດບິນ) ແທ້ບໍ່?"
    );
    if (!ok) return;
    resetToDefaults();
    setRoleFilter("all");
    showToast("ຄືນຄ່າສິດ Role ເລີ່ມຕົ້ນສຳເລັດແລ້ວ");
  };

  return (
    <div className="space-y-4">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-2xl px-4 py-3 shadow-xl border animate-in slide-in-from-bottom duration-200 ${
            toast.type === "success"
              ? "bg-emerald-600 text-white border-emerald-500 shadow-emerald-600/20"
              : "bg-rose-600 text-white border-rose-500 shadow-rose-600/20"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span className="text-xs font-bold">{toast.text}</span>
        </div>
      )}

      {/* 1. Header Bar & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 sm:p-5 rounded-2xl border border-zinc-200/80 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
            {activeTab === "staff" ? (
              <Users className="h-5 w-5" />
            ) : (
              <Shield className="h-5 w-5" />
            )}
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 leading-tight">
              ຈັດການພະນັກງານ & ສິດການໃຊ້ງານ
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              ຄຸ້ມຄອງບັນຊີພະນັກງານ, ກຳນົດ Role ໃໝ່ ແລະ ເປີດ/ປິດການສະແດງເມນູໃນ Sidebar
            </p>
          </div>
        </div>

        <div className="flex w-full sm:w-auto flex-wrap items-center gap-2">
          {/* Tab Switcher */}
          <div className="flex w-full sm:w-auto items-center bg-slate-100 p-1 rounded-xl border border-slate-200/80">
            <button
              type="button"
              onClick={() => setActiveTab("staff")}
              className={`flex-1 sm:flex-initial justify-center px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeTab === "staff"
                  ? "bg-white text-emerald-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Users className="h-3.5 w-3.5 shrink-0" />
              <span>ບັນຊີພະນັກງານ</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("roles")}
              className={`flex-1 sm:flex-initial justify-center px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                activeTab === "roles"
                  ? "bg-white text-emerald-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Shield className="h-3.5 w-3.5 shrink-0" />
              <span>ຈັດການ Role & ເມນູ ({roles.length})</span>
            </button>
          </div>

          <div className="flex w-full sm:w-auto items-center gap-2">
            <HeaderRefreshButton />

            {activeTab === "staff" ? (
              <button
                type="button"
                onClick={handleOpenCreateModal}
                className="flex flex-1 sm:flex-initial justify-center items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 sm:py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 active:scale-95 transition-all cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>ເພີ່ມພະນັກງານໃໝ່</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleOpenCreateRoleModal}
                className="flex flex-1 sm:flex-initial justify-center items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 sm:py-2 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 active:scale-95 transition-all cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>ເພີ່ມ Role ໃໝ່</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {activeTab === "staff" ? (
        <>
          {isError && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-3 text-xs text-rose-700 font-semibold">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
                <span>
                  {(staffLoadError as Error)?.message || "ບໍ່ສາມາດໂຫຼດຂໍ້ມູນພະນັກງານຈາກຖານຂໍ້ມູນໄດ້"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => refetch()}
                className="px-3 py-1 rounded-lg bg-white border border-rose-200 text-rose-700 font-bold hover:bg-rose-100 cursor-pointer shrink-0"
              >
                ລອງໃໝ່
              </button>
            </div>
          )}

          {!isLoading && staffApi.isPasswordColumnAvailable() === false && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-2.5 text-xs text-amber-800">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
              <div className="leading-relaxed">
                <span className="font-bold">ແຈ້ງເຕືອນຖານຂໍ້ມູນ:</span> ຕາຕະລາງ{" "}
                <code className="font-mono font-bold bg-amber-100 px-1 py-0.5 rounded">public.users</code>{" "}
                ຍັງບໍ່ມີຄໍລຳ{" "}
                <code className="font-mono font-bold bg-amber-100 px-1 py-0.5 rounded">password_hash</code>{" "}
                ກະລຸນາ Run ໄຟລ໌{" "}
                <code className="font-mono font-bold bg-amber-100 px-1 py-0.5 rounded">
                  supabase/migrations/014_add_user_password_hash.sql
                </code>{" "}
                ໃນ Supabase SQL Editor ເພື່ອໃຫ້ລະຫັດຜ່ານບັນທຶກລົງຖານຂໍ້ມູນຮ່ວມກັນທຸກເຄື່ອງ.
              </div>
            </div>
          )}

          {/* 2. Top Summary KPI Cards (Compact 2-Line Design) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {/* Total Staff */}
            <div className="rounded-xl border border-zinc-200/80 bg-white p-2.5 sm:p-3 shadow-2xs">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-[11px] font-bold text-slate-600 truncate">ພະນັກງານທັງໝົດ</span>
                <div className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-50 text-emerald-700 shrink-0">
                  <Users className="h-3.5 w-3.5" />
                </div>
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums mt-1 leading-tight">
                {stats.total} <span className="text-[11px] font-normal text-slate-400">ຄົນ</span>
              </div>
            </div>

            {/* Active Staff */}
            <div className="rounded-xl border border-zinc-200/80 bg-white p-2.5 sm:p-3 shadow-2xs">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-[11px] font-bold text-slate-600 truncate">ກຳລັງປະຕິບັດງານ</span>
                <div className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-50 text-emerald-700 shrink-0">
                  <UserCheck className="h-3.5 w-3.5" />
                </div>
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-emerald-600 tabular-nums mt-1 leading-tight">
                {stats.active} <span className="text-[11px] font-normal text-slate-400">ຄົນ</span>
              </div>
            </div>

            {/* Managers & Owners */}
            <div className="rounded-xl border border-zinc-200/80 bg-white p-2.5 sm:p-3 shadow-2xs">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-[11px] font-bold text-slate-600 truncate">ຜູ້ຈັດການ & ເຈົ້າຂອງ</span>
                <div className="flex h-6 w-6 items-center justify-center rounded-md bg-indigo-50 text-indigo-700 shrink-0">
                  <Shield className="h-3.5 w-3.5" />
                </div>
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums mt-1 leading-tight">
                {stats.managers} <span className="text-[11px] font-normal text-slate-400">ຄົນ</span>
              </div>
            </div>

            {/* Cashiers */}
            <div className="rounded-xl border border-zinc-200/80 bg-white p-2.5 sm:p-3 shadow-2xs">
              <div className="flex items-center justify-between text-slate-500">
                <span className="text-[11px] font-bold text-slate-600 truncate">ພະນັກງານຂາຍ</span>
                <div className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-50 text-amber-700 shrink-0">
                  <KeyRound className="h-3.5 w-3.5" />
                </div>
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums mt-1 leading-tight">
                {stats.cashiers} <span className="text-[11px] font-normal text-slate-400">ຄົນ</span>
              </div>
            </div>
          </div>

          {/* 3. Search & Filter Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-3 sm:p-3.5 rounded-2xl border border-zinc-200/80 shadow-2xs">
            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="ຄົ້ນຫາຊື່ພະນັກງານ, username, ອີເມວ..."
                className="h-9 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-xs outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/10 transition-colors"
              />
            </div>

            {/* Role Filter Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
              {roleFilterTabs.map((tab) => {
                const isActive = roleFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setRoleFilter(tab.key)}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer shrink-0 ${
                      isActive
                        ? "bg-emerald-600 text-white shadow-2xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Staff Directory Table */}
          <StaffTable
            staffList={filteredStaff}
            isLoading={isLoading}
            onEdit={handleOpenEditModal}
            onChangePin={handleOpenPinModal}
            onToggleStatus={handleToggleStatus}
            onDelete={handleDeleteStaff}
            onAddNew={handleOpenCreateModal}
          />
        </>
      ) : (
        <div className="space-y-3">
          {/* Role Toolbar Info */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white px-4 py-3 rounded-2xl border border-zinc-200/80 shadow-2xs">
            <p className="text-xs text-slate-600">
              ສ້າງ Role ໃໝ່ ຫຼື ແກ້ໄຂ Role ເພື່ອກຳນົດວ່າພະນັກງານແຕ່ລະຕຳແໜ່ງສາມາດເຫັນ ແລະ ເຂົ້າໃຊ້ເມນູໃດໄດ້ແດ່
            </p>
            <button
              type="button"
              onClick={handleResetRoles}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>ຄືນຄ່າເລີ່ມຕົ້ນ</span>
            </button>
          </div>

          {/* Role Cards Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {roles.map((role) => {
              const staffCount = staffList.filter((s) => s.role === role.id).length;

              return (
                <div
                  key={role.id}
                  className="bg-white rounded-2xl border border-zinc-200/80 p-4 shadow-2xs flex flex-col justify-between gap-3.5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border ${role.badgeClass}`}
                          >
                            <Shield className="h-3 w-3" />
                            <span>{role.name_lo}</span>
                          </span>
                          {role.isSystem && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold">
                              <Lock className="h-2.5 w-2.5" />
                              ລະບົບຫຼັກ
                            </span>
                          )}
                          <span className="text-[11px] font-semibold text-slate-400">
                            ({staffCount} ຄົນ)
                          </span>
                        </div>

                        <p className="text-xs text-slate-500 mt-1.5">
                          {role.description_lo || role.name_en}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenEditRoleModal(role)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-700 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>ແກ້ໄຂ</span>
                        </button>

                        {!role.isSystem && (
                          <button
                            type="button"
                            onClick={() => handleDeleteRole(role)}
                            className="p-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 transition-colors cursor-pointer"
                            title="ລຶບ Role ນີ້"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Menu Permissions Summary */}
                    <div className="mt-3 pt-3 border-t border-slate-100">
                      <div className="text-[11px] font-bold text-slate-500 mb-2">
                        ເມນູທີ່ອະນຸຍາດ ({role.allowedMenus.length}/{APP_MENU_DEFINITIONS.length}):
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {APP_MENU_DEFINITIONS.map((menu) => {
                          const enabled = role.allowedMenus.includes(menu.href);
                          return (
                            <span
                              key={menu.href}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold border ${
                                enabled
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : "bg-slate-50 text-slate-400 border-slate-200/70 line-through"
                              }`}
                            >
                              {enabled ? (
                                <Eye className="h-3 w-3 shrink-0" />
                              ) : (
                                <EyeOff className="h-3 w-3 shrink-0" />
                              )}
                              <span>{menu.name_lo}</span>
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Staff Create / Edit Modal */}
      <StaffFormModal
        key={`staff-modal-${editingStaff?.id || "new"}-${isFormModalOpen}`}
        staff={editingStaff}
        isOpen={isFormModalOpen}
        onClose={() => setIsFormModalOpen(false)}
        onSubmit={handleFormSubmit}
      />

      {/* Touch 6-Digit PIN Modal */}
      <StaffPinModal
        key={`pin-modal-${pinEditingStaff?.id || "none"}-${Boolean(pinEditingStaff)}`}
        staff={pinEditingStaff}
        isOpen={Boolean(pinEditingStaff)}
        onClose={() => setPinEditingStaff(null)}
        onSavePin={handleSavePin}
      />

      {/* Role Create / Edit Modal */}
      <RoleFormModal
        isOpen={isRoleModalOpen}
        role={editingRole}
        onClose={() => setIsRoleModalOpen(false)}
        onSaved={(saved) => {
          showToast(
            editingRole
              ? `ອັບເດດສິດ Role "${saved.name_lo}" ສຳເລັດແລ້ວ`
              : `ສ້າງ Role "${saved.name_lo}" ສຳເລັດແລ້ວ`
          );
        }}
      />
    </div>
  );
}
