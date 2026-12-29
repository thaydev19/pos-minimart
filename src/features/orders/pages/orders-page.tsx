"use client";

// ============================================================================
// OrdersPage: Comprehensive Sales Order History & Integrated Shifts Tab
// 100% Real Supabase + Dexie Offline DB, Strict Lao Localization
// ============================================================================

import React, { useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  Receipt,
  Search,
  Printer,
  Clock,
  X,
  Ban,
  Calendar,
  Loader2,
} from "lucide-react";
import { useOrders } from "../hooks/useOrders";
import { useOrderStore } from "../stores/order.store";
import { ordersApi } from "../api/orders.api";
import { OrderSummaryCards } from "../components/OrderSummaryCards";
import { OrdersTable } from "../components/OrdersTable";
import { triggerHapticFeedback } from "@/utils/haptics";
import { HeaderRefreshButton } from "@/components/HeaderRefreshButton";
import { HardwareService } from "@/features/pos/services/hardware.service";
import { DEFAULT_STORE } from "@/features/pos/constants/pos.constants";
import { ReceiptData } from "@/utils/printer.adapter";
import { formatReceiptDateTime } from "../utils/order.util";
import { toLocalDateInputValue } from "@/utils/dateRange.util";
import { toast } from "sonner";

const OrderDetailModal = dynamic(
  () => import("../components/OrderDetailModal").then((m) => m.OrderDetailModal),
  { ssr: false }
);
const VoidOrderDialog = dynamic(
  () => import("../components/VoidOrderDialog").then((m) => m.VoidOrderDialog),
  { ssr: false }
);
const Receipt80mmTemplate = dynamic(
  () =>
    import("../components/Receipt80mmTemplate").then(
      (m) => m.Receipt80mmTemplate
    ),
  { ssr: false }
);
const ShiftsPage = dynamic(
  () => import("@/features/shifts/pages/shifts-page").then((m) => m.ShiftsPage),
  { ssr: false }
);

export function OrdersPage() {
  const [activeTab, setActiveTab] = useState<"orders" | "shifts">("orders");
  const { orders, totalCount, kpis, isLoading, isFetchingRange, refresh } = useOrders();

  const filters = useOrderStore((s) => s.filters);
  const setDateRange = useOrderStore((s) => s.setDateRange);
  const setCustomDate = useOrderStore((s) => s.setCustomDate);
  const setPaymentMethod = useOrderStore((s) => s.setPaymentMethod);
  const setStatus = useOrderStore((s) => s.setStatus);
  const setSearchTerm = useOrderStore((s) => s.setSearchTerm);

  const selectedOrderForDetail = useOrderStore((s) => s.selectedOrderForDetail);
  const closeDetail = useOrderStore((s) => s.closeDetail);
  const openVoidDialog = useOrderStore((s) => s.openVoidDialog);
  const hasOrderForVoid = useOrderStore((s) => Boolean(s.orderForVoid));
  const orderForReprint = useOrderStore((s) => s.orderForReprint);
  const setReprintOrder = useOrderStore((s) => s.setReprintOrder);
  const [isPrintingReceipt, setIsPrintingReceipt] = useState(false);
  const customDateInputRef = useRef<HTMLInputElement>(null);

  const handlePrintReceipt = async () => {
    if (!orderForReprint || isPrintingReceipt) return;
    setIsPrintingReceipt(true);
    triggerHapticFeedback(30);

    try {
      let resolvedOrder = orderForReprint;
      if (
        (!resolvedOrder.items || resolvedOrder.items.length === 0) &&
        resolvedOrder.items_loaded === false
      ) {
        const fetched = await ordersApi.getOrderById(resolvedOrder.id);
        if (fetched) resolvedOrder = fetched;
      }

      const receiptData: ReceiptData = {
        orderNumber: resolvedOrder.order_number,
        dateTime: formatReceiptDateTime(resolvedOrder.offline_created_at),
        cashierName: resolvedOrder.cashier_name || "ພະນັກງານຂາຍ",
        items: (resolvedOrder.items || []).map((item) => ({
          name: item.product_name || "ສິນຄ້າ",
          unitName: item.unit_name || "ອັນ",
          qty: item.quantity,
          unitPrice: item.unit_price,
          totalPrice: item.total_price,
          discountAmount: item.discount_amount,
        })),
        subtotal: resolvedOrder.subtotal,
        discountAmount: resolvedOrder.discount_amount,
        vatAmount: resolvedOrder.vat_amount,
        finalTotal: resolvedOrder.final_total,
        paymentMethod: resolvedOrder.payment_method,
        cashTendered: resolvedOrder.cash_tendered,
        changeAmount: resolvedOrder.change_amount,
        storeName: DEFAULT_STORE.name_lo,
        storeBranch: DEFAULT_STORE.branch,
        storeTel: DEFAULT_STORE.phone,
        storeTaxCode: DEFAULT_STORE.taxCode,
      };

      const res = await HardwareService.printReceipt(receiptData, {
        skipDrawerKick: true,
      });
      if (res.success) {
        toast.success(res.message);
      } else {
        toast.error(res.message);
      }
    } finally {
      setIsPrintingReceipt(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 1. Header Bar with Tab Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 sm:p-5 rounded-2xl border border-zinc-200/80 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
            <Receipt className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 leading-tight">
              ປະຫວັດບິນຂາຍ & ກະເຮັດວຽກ (Sales & Shifts)
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              ກວດສອບລາຍການບິນ, ພິມບິນຄືນ (80mm) ແລະ ຕິດຕາມກະຂາຍເຄື່ອງ
            </p>
          </div>
        </div>

        <div className="flex w-full sm:w-auto items-center gap-2">
          {/* Main Module Tab Toggle (min-h-[48px]) */}
          <div className="flex flex-1 sm:flex-initial items-center rounded-2xl border border-slate-200 bg-slate-50 p-1.5 shadow-2xs min-w-0">
            <button
              type="button"
              onClick={() => {
                triggerHapticFeedback(20);
                setActiveTab("orders");
              }}
              className={`flex flex-1 sm:flex-initial justify-center min-h-[44px] h-11 items-center gap-1.5 sm:gap-2 rounded-xl px-2.5 sm:px-4 text-xs sm:text-sm font-extrabold transition-all cursor-pointer active:scale-95 touch-manipulation whitespace-nowrap ${
                activeTab === "orders"
                  ? "bg-white text-emerald-800 shadow-sm border border-slate-200/60"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              <Receipt className="h-4 w-4 shrink-0" />
              <span>ປະຫວັດບິນ ({orders.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHapticFeedback(20);
                setActiveTab("shifts");
              }}
              className={`flex flex-1 sm:flex-initial justify-center min-h-[44px] h-11 items-center gap-1.5 sm:gap-2 rounded-xl px-2.5 sm:px-4 text-xs sm:text-sm font-extrabold transition-all cursor-pointer active:scale-95 touch-manipulation whitespace-nowrap ${
                activeTab === "shifts"
                  ? "bg-white text-emerald-800 shadow-sm border border-slate-200/60"
                  : "text-slate-500 hover:text-slate-900"
              }`}
            >
              <Clock className="h-4 w-4 shrink-0" />
              <span>ກະຂາຍເຄື່ອງ</span>
            </button>
          </div>

          <HeaderRefreshButton />
        </div>
      </div>

      {/* 2. Tab Contents */}
      {activeTab === "shifts" ? (
        <ShiftsPage />
      ) : (
        <>
          {/* Orders Top Summary KPIs */}
          <OrderSummaryCards kpis={kpis} isLoading={isFetchingRange} />

          {/* Orders Filter & Search Toolbar (Compact for small POS screens) */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 bg-white p-3 rounded-2xl border border-zinc-200/80 shadow-2xs select-none touch-manipulation">
            {/* Row/Group 1: Search Input + Payment & Status Filters */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 flex-1 min-w-0">
              <div className="relative w-full sm:w-auto sm:flex-1 sm:min-w-[180px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={filters.searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="ຄົ້ນຫາເລກບິນ, ພະນັກງານ, ສິນຄ້າ..."
                  className="h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-xs font-semibold outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/10 transition-colors"
                />
              </div>

              <select
                value={filters.paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as any)}
                className="h-10 flex-1 sm:flex-initial rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 outline-none focus:border-emerald-600 cursor-pointer shrink-0"
              >
                <option value="all">ທຸກຊ່ອງທາງ</option>
                <option value="cash">ເງິນສົດ</option>
                <option value="transfer">LAO QR</option>
              </select>

              <select
                value={filters.status}
                onChange={(e) => setStatus(e.target.value as any)}
                className="h-10 flex-1 sm:flex-initial rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-slate-700 outline-none focus:border-emerald-600 cursor-pointer shrink-0"
              >
                <option value="all">ທຸກສະຖານະ</option>
                <option value="completed">ສຳເລັດ</option>
                <option value="cancelled">ຍົກເລີກ</option>
              </select>
            </div>

            {/* Row/Group 2: Date Range Chips + Inline Date Picker (1-line horizontal scroll on phone) */}
            <div className="flex w-full xl:w-auto flex-nowrap sm:flex-wrap overflow-x-auto no-scrollbar items-center rounded-xl border border-slate-200 bg-slate-50 p-1 shadow-2xs gap-0.5 shrink-0">
              {(["today", "yesterday", "week", "month", "all"] as const).map((r) => {
                const labelMap = {
                  today: "ມື້ນີ້",
                  yesterday: "ມື້ວານ",
                  week: "7 ວັນ",
                  month: "30 ວັນ",
                  all: "ທັງໝົດ",
                };
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      triggerHapticFeedback(20);
                      setDateRange(r);
                    }}
                    className={`h-8 rounded-lg px-2.5 text-xs font-bold transition-all cursor-pointer active:scale-95 whitespace-nowrap ${
                      filters.dateRange === r
                        ? "bg-white text-emerald-800 shadow-2xs border border-slate-200/80"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {labelMap[r]}
                  </button>
                );
              })}

              {filters.dateRange === "custom" ? (
                <label className="flex items-center gap-1 h-8 rounded-lg border border-emerald-400 bg-white px-2 text-xs font-bold text-emerald-800 shadow-2xs cursor-pointer">
                  <Calendar className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <input
                    ref={customDateInputRef}
                    type="date"
                    value={filters.customDate}
                    max={toLocalDateInputValue()}
                    onChange={(e) => {
                      if (!e.target.value) return;
                      triggerHapticFeedback(20);
                      setCustomDate(e.target.value);
                    }}
                    className="bg-transparent outline-none text-xs font-bold cursor-pointer w-[112px]"
                  />
                </label>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    triggerHapticFeedback(20);
                    setDateRange("custom");
                    setTimeout(() => {
                      try {
                        customDateInputRef.current?.showPicker?.();
                      } catch {}
                    }, 20);
                  }}
                  className="h-8 rounded-lg px-2.5 text-xs font-bold text-slate-500 hover:text-slate-800 transition-all cursor-pointer active:scale-95 flex items-center gap-1 whitespace-nowrap"
                >
                  <Calendar className="h-3.5 w-3.5 text-emerald-600" />
                  <span>ວັນທີ</span>
                </button>
              )}

              {isFetchingRange && (
                <div
                  className="flex items-center gap-1 px-2 text-[11px] font-bold text-emerald-700 whitespace-nowrap shrink-0"
                  aria-live="polite"
                >
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                  <span className="hidden sm:inline">ກຳລັງໂຫຼດ...</span>
                </div>
              )}
            </div>
          </div>

          {/* Orders Table */}
          <div
            className={`relative transition-opacity duration-200 ${
              isFetchingRange && orders.length > 0 ? "opacity-60" : "opacity-100"
            }`}
          >
            {isFetchingRange && (
              <div className="mb-2 flex items-center justify-center gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/90 px-3 py-1.5 text-xs font-bold text-emerald-800 shadow-2xs">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600 shrink-0" />
                <span>ກຳລັງໂຫຼດຂໍ້ມູນບິນຕາມຊ່ວງເວລາທີ່ເລືອກ...</span>
              </div>
            )}
            <OrdersTable orders={orders} isLoading={isLoading} />
          </div>

          {/* Touch-Friendly Order Details Modal & Void Dialog (mounted only when active) */}
          {selectedOrderForDetail && (
            <OrderDetailModal
              order={selectedOrderForDetail}
              isOpen={true}
              onClose={closeDetail}
              onVoid={(ord) => {
                closeDetail();
                openVoidDialog(ord);
              }}
              onReprint={(ord) => {
                setReprintOrder(ord);
              }}
            />
          )}
          {hasOrderForVoid && <VoidOrderDialog />}

          {/* 80mm Reprint Preview Modal (Compact Modal for POS screens) */}
          {orderForReprint && (
            <div className="receipt-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/65 select-none">
              <div
                style={{ maxWidth: "380px", width: "100%" }}
                className="receipt-modal-card relative w-full max-w-[380px] max-h-[90vh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden"
              >
                <div className="flex items-center justify-between border-b border-slate-100 py-2.5 px-4 shrink-0 bg-white no-print">
                  <h3 className="font-extrabold text-xs sm:text-sm text-slate-900 flex items-center gap-2">
                    <Printer className="h-4 w-4 text-emerald-600" />
                    <span>ພິມໃບບິນຂາຍ (80mm)</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setReprintOrder(null)}
                    className="h-7 w-7 flex items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Printable container (Scroll Container with p-2.5) */}
                <div className="receipt-modal-body flex-1 overflow-y-auto min-h-0 bg-slate-100/70 p-2.5">
                  <Receipt80mmTemplate order={orderForReprint} />
                </div>

                {/* Modal Footer (py-2.5 px-4, h-9 buttons) */}
                <div className="flex items-center justify-between gap-2 py-2.5 px-4 border-t border-slate-100 shrink-0 bg-white no-print">
                  <div>
                    {orderForReprint.status === "completed" && (
                      <button
                        type="button"
                        onClick={() => {
                          const targetOrder = orderForReprint;
                          triggerHapticFeedback(30);
                          setReprintOrder(null);
                          openVoidDialog(targetOrder);
                        }}
                        className="h-9 px-3 flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700 hover:bg-rose-100 active:scale-95 transition-all cursor-pointer"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        <span>ຍົກເລີກບິນ</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setReprintOrder(null)}
                      className="h-9 px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      ປິດ
                    </button>
                    <button
                      type="button"
                      onClick={handlePrintReceipt}
                      disabled={isPrintingReceipt}
                      className="h-9 px-4 flex items-center gap-1.5 rounded-xl bg-emerald-600 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 active:scale-95 disabled:opacity-60 transition-all cursor-pointer"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>{isPrintingReceipt ? "ກຳລັງພິມ..." : "ກົດພິມດຽວນີ້"}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
