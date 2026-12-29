"use client";

// ============================================================================
// Dashboard Overview Page (ພາບລວມຍອດຂາຍ, ຕົ້ນທຶນ, ກຳໄລ & ສະຖິຕິຮ້ານ)
// 100% Real Database Connected with TanStack / Zustand & Supabase Queries
// ============================================================================

import React, { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  LayoutDashboard,
  TrendingUp,
  ShoppingBag,
  AlertTriangle,
  Boxes,
  ArrowUpRight,
  RefreshCw,
  CheckCircle2,
  Coins,
  Percent,
  Wallet,
  QrCode,
  Calendar,
  Loader2,
} from "lucide-react";
import { useDashboardStore } from "../stores/dashboard.store";
import { DashboardTimeRange, DashboardRecentOrder } from "../types/dashboard.types";
import { formatLak } from "@/utils/formatLakCurrency";
import type { OrderRecord } from "@/features/orders/types/order.types";
import { ordersApi } from "@/features/orders/api/orders.api";
import { DEFAULT_STORE } from "@/features/pos/constants/pos.constants";
import { toLocalDateInputValue } from "@/utils/dateRange.util";

const OrderDetailModal = dynamic(
  () =>
    import("@/features/orders/components/OrderDetailModal").then(
      (m) => m.OrderDetailModal
    ),
  { ssr: false }
);

export function DashboardPage() {
  const {
    timeRange,
    customDate,
    setTimeRange,
    setCustomDate,
    kpis,
    paymentBreakdown,
    stockAlerts,
    recentOrders,
    isLoading,
    loadDashboardStats,
  } = useDashboardStore();

  const [selectedOrder, setSelectedOrder] = useState<OrderRecord | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const customDateInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadDashboardStats();
  }, [timeRange, loadDashboardStats]);

  const handleRowClick = async (ord: DashboardRecentOrder) => {
    try {
      const fullOrder = await ordersApi.getOrderById(ord.id);
      if (fullOrder) {
        setSelectedOrder(fullOrder);
      } else {
        setSelectedOrder({
          id: ord.id,
          store_id: DEFAULT_STORE.id,
          cashier_id: "cashier",
          order_number: ord.orderNumber,
          subtotal: ord.total,
          discount_amount: 0,
          vat_amount: 0,
          final_total: ord.total,
          payment_method: ord.paymentMethod.toLowerCase().includes("cash") ? "cash" : "transfer",
          cash_tendered: ord.total,
          change_amount: 0,
          status: (ord.status as any) || "completed",
          offline_created_at: ord.createdAt,
          items: [],
        });
      }
      setIsDetailOpen(true);
    } catch {
      // Fallback
      setSelectedOrder({
        id: ord.id,
        store_id: DEFAULT_STORE.id,
        cashier_id: "cashier",
        order_number: ord.orderNumber,
        subtotal: ord.total,
        discount_amount: 0,
        vat_amount: 0,
        final_total: ord.total,
        payment_method: "cash",
        cash_tendered: ord.total,
        change_amount: 0,
        status: "completed",
        offline_created_at: ord.createdAt,
        items: [],
      });
      setIsDetailOpen(true);
    }
  };

  const timeRangeOptions: { id: DashboardTimeRange; label: string }[] = [
    { id: "today", label: "ມື້ນີ້" },
    { id: "yesterday", label: "ມື້ວານ" },
    { id: "week", label: "7 ວັນ" },
    { id: "month", label: "30 ວັນ" },
  ];

  const totalRevenue = kpis?.totalRevenue || 0;
  const totalCost = kpis?.totalCost || 0;
  const estimatedGrossProfit = kpis?.estimatedGrossProfit || 0;
  const grossProfitMarginPct = kpis?.grossProfitMarginPct || 0;
  const totalOrdersCount = kpis?.totalOrdersCount || 0;
  const averageOrderValue = kpis?.averageOrderValue || 0;

  return (
    <div className="space-y-5">
      {/* 1. Header Bar: Title, Range Filter & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 sm:p-5 rounded-2xl border border-zinc-200/80 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
            <LayoutDashboard className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 leading-tight">
              ພາບລວມລະບົບຮ້ານຄ້າ (Store Overview)
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              ອັບເດດສະຖິຕິຍອດຂາຍ, ຕົ້ນທຶນ, ກຳໄລ, ການຊຳລະເງິນ ແລະ ແຈ້ງເຕືອນສາງສິນຄ້າ (FEFO)
            </p>
          </div>
        </div>

        <div className="flex w-full sm:w-auto items-center gap-2 shrink-0 min-w-0">
          {/* Compact Time Range Selector (1-line horizontal scroll on phone, wrap on sm+) */}
          <div className="flex flex-1 sm:flex-initial min-w-0 flex-nowrap sm:flex-wrap overflow-x-auto no-scrollbar items-center rounded-xl bg-slate-100 p-1 border border-slate-200/80 shadow-2xs gap-0.5">
            {timeRangeOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTimeRange(opt.id)}
                className={`h-8.5 rounded-lg px-3 text-xs font-extrabold transition-all cursor-pointer active:scale-95 touch-manipulation select-none whitespace-nowrap ${
                  timeRange === opt.id
                    ? "bg-white text-emerald-800 shadow-2xs border border-slate-200/80"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {opt.label}
              </button>
            ))}

            {timeRange === "custom" ? (
              <label className="flex items-center gap-1 h-8.5 rounded-lg border border-emerald-400 bg-white px-2 text-xs font-extrabold text-emerald-800 shadow-2xs cursor-pointer">
                <Calendar className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                <input
                  ref={customDateInputRef}
                  type="date"
                  value={customDate}
                  max={toLocalDateInputValue()}
                  onChange={(e) => {
                    if (!e.target.value) return;
                    setCustomDate(e.target.value);
                  }}
                  className="bg-transparent outline-none text-xs font-extrabold cursor-pointer w-[112px]"
                />
              </label>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setTimeRange("custom");
                  setTimeout(() => {
                    try {
                      customDateInputRef.current?.showPicker?.();
                    } catch {}
                  }, 20);
                }}
                className="h-8.5 rounded-lg px-3 text-xs font-extrabold text-slate-600 hover:text-slate-900 transition-all cursor-pointer active:scale-95 touch-manipulation select-none flex items-center gap-1 whitespace-nowrap"
              >
                <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                <span>ວັນທີ</span>
              </button>
            )}
          </div>

          {/* Refresh Data Button */}
          <button
            type="button"
            onClick={() => loadDashboardStats(true)}
            disabled={isLoading}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-emerald-700 active:scale-95 transition-all shadow-2xs cursor-pointer disabled:opacity-50 touch-manipulation shrink-0"
            title="ໂຫຼດຂໍ້ມູນໃໝ່ (Refresh)"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin text-emerald-600" : ""}`} />
          </button>
        </div>
      </div>

      {/* Subtle loading banner when switching Dashboard time range on slow networks */}
      {isLoading && (
        <div
          className="flex items-center justify-center gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/90 px-3 py-1.5 text-xs font-bold text-emerald-800 shadow-2xs"
          aria-live="polite"
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600 shrink-0" />
          <span>ກຳລັງໂຫຼດສະຖິຕິຕາມຊ່ວງເວລາທີ່ເລືອກ...</span>
        </div>
      )}

      {/* 2. Primary Financial Metrics: Revenue, Cost, Gross Profit, Profit Margin (2x2 on Phone, 4-col on Desktop) */}
      <div
        className={`grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5 transition-opacity duration-200 ${
          isLoading ? "opacity-65" : "opacity-100"
        }`}
      >
        {/* Total Revenue */}
        <div className="flex flex-col justify-between rounded-2xl border border-emerald-200/80 bg-white p-3 sm:p-4 shadow-2xs min-w-0">
          <div className="flex items-start justify-between gap-1.5">
            <div className="min-w-0">
              <span className="text-[11px] sm:text-xs font-semibold text-slate-500 block truncate">ຍອດຂາຍລວມ (Total Revenue)</span>
              <div className="text-base sm:text-2xl font-black text-emerald-800 mt-1 tabular-nums truncate">
                {formatLak(totalRevenue)}
              </div>
            </div>
            <div className="flex h-8 w-8 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <TrendingUp className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
          </div>
          <div className="mt-2.5 sm:mt-3 flex items-center justify-between gap-1 text-[10.5px] sm:text-[11px] font-medium text-slate-500 pt-2 border-t border-slate-100">
            <span className="truncate">ຈຳນວນບິນຂາຍ:</span>
            <span className="font-bold text-slate-700 tabular-nums shrink-0">{totalOrdersCount} ບິນ</span>
          </div>
        </div>

        {/* Total Cost / Giá nhập */}
        <div className="flex flex-col justify-between rounded-2xl border border-amber-200/80 bg-white p-3 sm:p-4 shadow-2xs min-w-0">
          <div className="flex items-start justify-between gap-1.5">
            <div className="min-w-0">
              <span className="text-[11px] sm:text-xs font-semibold text-slate-500 block truncate">ຕົ້ນທຶນສິນຄ້າ (Total Cost)</span>
              <div className="text-base sm:text-2xl font-black text-amber-900 mt-1 tabular-nums truncate">
                {formatLak(totalCost)}
              </div>
            </div>
            <div className="flex h-8 w-8 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <Coins className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
          </div>
          <div className="mt-2.5 sm:mt-3 flex items-center justify-between text-[10.5px] sm:text-[11px] font-medium text-slate-500 pt-2 border-t border-slate-100">
            <span className="truncate">ມູນຄ່າຕົ້ນທຶນສິນຄ້າທີ່ຂາຍໄດ້</span>
          </div>
        </div>

        {/* Gross Profit / Tổng lãi */}
        <div className="flex flex-col justify-between rounded-2xl border border-indigo-200/80 bg-white p-3 sm:p-4 shadow-2xs min-w-0">
          <div className="flex items-start justify-between gap-1.5">
            <div className="min-w-0">
              <span className="text-[11px] sm:text-xs font-semibold text-slate-500 block truncate">ກຳໄລຂັ້ນຕົ້ນ (Gross Profit)</span>
              <div className="text-base sm:text-2xl font-black text-indigo-900 mt-1 tabular-nums truncate">
                +{formatLak(estimatedGrossProfit)}
              </div>
            </div>
            <div className="flex h-8 w-8 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
              <Percent className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
          </div>
          <div className="mt-2.5 sm:mt-3 flex items-center justify-between gap-1 text-[10.5px] sm:text-[11px] font-medium text-slate-500 pt-2 border-t border-slate-100">
            <span className="truncate">ກຳໄລ = ຍອດຂາຍ - ຕົ້ນທຶນ</span>
            <span className="hidden sm:inline font-bold text-indigo-700 shrink-0">+{formatLak(estimatedGrossProfit)}</span>
          </div>
        </div>

        {/* Profit Margin % */}
        <div className="flex flex-col justify-between rounded-2xl border border-purple-200/80 bg-white p-3 sm:p-4 shadow-2xs min-w-0">
          <div className="flex items-start justify-between gap-1.5">
            <div className="min-w-0">
              <span className="text-[11px] sm:text-xs font-semibold text-slate-500 block truncate">ອັດຕາກຳໄລ (Profit Margin)</span>
              <div className="text-base sm:text-2xl font-black text-purple-900 mt-1 tabular-nums truncate">
                +{grossProfitMarginPct}%
              </div>
            </div>
            <div className="flex h-8 w-8 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-purple-50 text-purple-700">
              <ShoppingBag className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
          </div>
          <div className="mt-2.5 sm:mt-3 flex items-center justify-between gap-1 text-[10.5px] sm:text-[11px] font-medium text-slate-500 pt-2 border-t border-slate-100">
            <span className="truncate">ສະເລ່ຍຕໍ່ບິນ:</span>
            <span className="font-bold text-slate-700 tabular-nums truncate">{formatLak(averageOrderValue)}</span>
          </div>
        </div>
      </div>

      {/* 3. Secondary Metrics: Payment Method Breakdown & FEFO Alert Highlights */}
      <div
        className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 transition-opacity duration-200 ${
          isLoading ? "opacity-65" : "opacity-100"
        }`}
      >
        {/* Cash Payment Stat */}
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-2xs flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-100">
              <Wallet className="h-5 w-5" />
            </div>
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                ຊຳລະເງິນສົດ (Cash)
              </span>
              <div className="text-base font-extrabold text-slate-900 tabular-nums">
                {formatLak(paymentBreakdown?.cashTotal || 0)}
              </div>
            </div>
          </div>
          <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-black text-emerald-800 tabular-nums">
            {paymentBreakdown?.cashPct || 0}% ({paymentBreakdown?.cashCount || 0} ບິນ)
          </span>
        </div>

        {/* Transfer / QR Payment Stat */}
        <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-2xs flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 border border-blue-100">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                ໂອນເງິນ / QR (Transfer)
              </span>
              <div className="text-base font-extrabold text-slate-900 tabular-nums">
                {formatLak(paymentBreakdown?.transferTotal || 0)}
              </div>
            </div>
          </div>
          <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-black text-blue-800 tabular-nums">
            {paymentBreakdown?.transferPct || 0}% ({paymentBreakdown?.transferCount || 0} ບິນ)
          </span>
        </div>

        {/* FEFO Expiry / Stock Alert Summary */}
        <div className="rounded-2xl border border-amber-200/80 bg-amber-50/40 p-4 shadow-2xs flex items-center justify-between sm:col-span-2 lg:col-span-1">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-2xs">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <span className="text-[11px] font-bold text-amber-900 uppercase tracking-wide">
                ເຕືອນສິນຄ້າ FEFO
              </span>
              <div className="text-base font-extrabold text-slate-900">
                {stockAlerts.length} ລາຍການ
              </div>
            </div>
          </div>
          <Link
            href="/inventory"
            className="rounded-xl bg-amber-500 hover:bg-amber-600 px-3 py-1.5 text-xs font-bold text-white shadow-2xs transition-all"
          >
            ກວດສອບ
          </Link>
        </div>
      </div>

      {/* 4. Main Grid: Real Recent Orders & FEFO Details */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Left 2 Cols: Real Recent POS Orders from DB */}
        <div className="lg:col-span-2 rounded-2xl border border-zinc-200/80 bg-white p-4 sm:p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3.5 border-b border-zinc-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">ລາຍການບິນຂາຍຫຼ້າສຸດ (Recent Orders)</h3>
              <p className="text-[11px] text-slate-400">ຂໍ້ມູນຈິງຈາກຖານຂໍ້ມູນ (Database Orders)</p>
            </div>
            <Link
              href="/orders"
              className="flex items-center gap-1 text-xs font-bold text-emerald-600 hover:text-emerald-700"
            >
              <span>ເບິ່ງທັງໝົດ</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {/* Mobile Compact Card List (< 768px) */}
          <div className="md:hidden space-y-2">
            {recentOrders.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400 font-semibold">
                ຍັງບໍ່ທັນມີລາຍການບິນຂາຍໃນຊ່ວງເວລານີ້
              </div>
            ) : (
              recentOrders.map((ord) => {
                const timeFormatted = ord.createdAt
                  ? new Date(ord.createdAt).toLocaleTimeString("lo-LA", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : "-";
                const isCash =
                  ord.paymentMethod.includes("Cash") || ord.paymentMethod.includes("ສົດ");

                return (
                  <div
                    key={ord.id}
                    onClick={() => handleRowClick(ord)}
                    className="rounded-xl border border-zinc-200/80 bg-slate-50/40 p-3 active:bg-emerald-50/70 transition-colors cursor-pointer touch-manipulation select-none"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-black text-slate-900 text-xs truncate">
                        {ord.orderNumber}
                      </span>
                      <span className="font-black text-slate-900 text-sm tabular-nums shrink-0">
                        {formatLak(ord.total)}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1.5 text-slate-500 font-medium min-w-0">
                        <span>{timeFormatted}</span>
                        <span className="text-slate-300">•</span>
                        <span className="font-bold text-slate-700">{ord.itemsCount} ລາຍການ</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`rounded-lg px-2 py-0.5 text-[10px] font-bold border ${
                            isCash
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                              : "bg-blue-50 text-blue-700 border-blue-200"
                          }`}
                        >
                          {ord.paymentMethod}
                        </span>
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-bold">
                          <CheckCircle2 className="h-2.5 w-2.5" />
                          <span>{ord.status}</span>
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop & POS Table (>= 768px) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zinc-200/80 bg-slate-50/70 text-[11px] text-slate-500 uppercase font-bold tracking-wider">
                  <th className="py-3 px-4">ລະຫັດບິນ (Bill No.)</th>
                  <th className="py-3 px-3">ເວລາ</th>
                  <th className="py-3 px-3">ຈຳນວນ</th>
                  <th className="py-3 px-3">ຊ່ອງທາງ</th>
                  <th className="py-3 px-4 text-right">ຍອດລວມ (Total)</th>
                  <th className="py-3 px-3 text-center">ສະຖານະ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {recentOrders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-12 text-center text-slate-400 font-semibold">
                      ຍັງບໍ່ທັນມີລາຍການບິນຂາຍໃນຊ່ວງເວລານີ້
                    </td>
                  </tr>
                ) : (
                  recentOrders.map((ord) => {
                    const timeFormatted = ord.createdAt
                      ? new Date(ord.createdAt).toLocaleTimeString("lo-LA", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })
                      : "-";

                    return (
                      <tr
                        key={ord.id}
                        onClick={() => handleRowClick(ord)}
                        className="hover:bg-emerald-50/60 active:bg-emerald-100/70 cursor-pointer touch-manipulation select-none group"
                        title="ແຕະເພື່ອເບິ່ງລາຍລະອຽດບິນ & ພິມບິນຄືນ"
                      >
                        <td className="py-4 px-4 font-mono font-black text-slate-900 group-hover:text-emerald-700 text-xs sm:text-sm">
                          {ord.orderNumber}
                        </td>
                        <td className="py-4 px-3 text-slate-600 font-medium">{timeFormatted}</td>
                        <td className="py-4 px-3 text-slate-700 font-bold">{ord.itemsCount} ລາຍການ</td>
                        <td className="py-4 px-3">
                          <span
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold border ${
                              ord.paymentMethod.includes("Cash") || ord.paymentMethod.includes("ສົດ")
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-blue-50 text-blue-700 border-blue-200"
                            }`}
                          >
                            {ord.paymentMethod}
                          </span>
                        </td>
                        <td className="py-4 px-4 text-right font-black text-slate-900 text-sm tabular-nums">
                          {formatLak(ord.total)}
                        </td>
                        <td className="py-4 px-3 text-center">
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-[10px] font-bold">
                            <CheckCircle2 className="h-3 w-3" />
                            <span>{ord.status}</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right 1 Col: FEFO Expiry & Quick Links */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-amber-200/80 bg-amber-50/30 p-4 shadow-2xs">
            <div className="flex items-center gap-2 mb-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500 text-white shadow-2xs">
                <AlertTriangle className="h-4 w-4" />
              </div>
              <h3 className="text-xs font-bold text-slate-900">ແຈ້ງເຕືອນ FEFO (ວັນໝົດອາຍຸ)</h3>
            </div>
            
            {stockAlerts.length === 0 ? (
              <p className="text-[11px] text-slate-600 leading-relaxed">
                ບໍ່ມີສິນຄ້າໃກ້ໝົດອາຍຸໃນໄລຍະ 30 ວັນນີ້. ສິນຄ້າທັງໝົດຢູ່ໃນສະພາບສົດໃໝ່!
              </p>
            ) : (
              <div className="space-y-2 mt-2">
                {stockAlerts.slice(0, 3).map((alert) => (
                  <div
                    key={alert.id}
                    className="rounded-xl border border-amber-200 bg-white p-2.5 text-xs shadow-2xs"
                  >
                    <div className="font-bold text-slate-800 truncate">{alert.productName}</div>
                    <div className="text-[10.5px] text-amber-700 mt-0.5">{alert.detail}</div>
                  </div>
                ))}
              </div>
            )}

            <Link
              href="/inventory"
              className="mt-3 block text-center rounded-xl bg-amber-500 hover:bg-amber-600 px-3 py-1.5 text-xs font-bold text-white shadow-2xs transition-all"
            >
              ຈັດການລັອດສິນຄ້າ FEFO
            </Link>
          </div>

          <div className="rounded-2xl border border-zinc-200/80 bg-white p-4 shadow-2xs space-y-2">
            <h4 className="text-xs font-bold text-slate-800">ເມນູດ່ວນອື່ນໆ</h4>
            <div className="space-y-1.5">
              <Link
                href="/products"
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 p-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <span>ສິນຄ້າ & ຫົວໜ່ວຍຂາຍ</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />
              </Link>
              <Link
                href="/categories"
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 p-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <span>ໝວດໝູ່ສິນຄ້າ</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />
              </Link>
              <Link
                href="/settings"
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 p-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <span>ຕັ້ງຄ່າຮ້ານຄ້າ & ເຄື່ອງພິມ</span>
                <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Order Detail Modal (mounted only when open) */}
      {isDetailOpen && selectedOrder && (
        <OrderDetailModal
          order={selectedOrder}
          isOpen={true}
          onClose={() => setIsDetailOpen(false)}
        />
      )}
    </div>
  );
}
