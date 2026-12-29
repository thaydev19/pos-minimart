// ============================================================================
// Order Store: State Management for Order Filters, Per-Range Fetching & Modals
// ============================================================================

import { create } from "zustand";
import { OrderRecord, OrdersFilter, OrdersDateRange } from "../types/order.types";
import { ordersApi } from "../api/orders.api";
import { getOrderRangeBounds } from "../utils/order.util";
import { toLocalDateInputValue } from "@/utils/dateRange.util";

interface CachedOrderRange {
  records: OrderRecord[];
  fetchedAt: number;
}

interface OrderState {
  orders: OrderRecord[];
  ordersByRangeKey: Record<string, CachedOrderRange>;
  isLoading: boolean;
  isFetchingRange: boolean;
  lastFetchedAt: number;
  filters: OrdersFilter;

  selectedOrderForDetail: OrderRecord | null;
  orderForVoid: OrderRecord | null;
  orderForReprint: OrderRecord | null;

  // Actions
  loadOrders: (forceRefresh?: boolean) => Promise<void>;
  markOrderCancelled: (orderId: string, reason?: string) => void;
  setDateRange: (range: OrdersDateRange) => void;
  setCustomDate: (dateStr: string) => void;
  setPaymentMethod: (method: "all" | "cash" | "transfer" | "lao_qr") => void;
  setStatus: (status: "all" | "completed" | "cancelled") => void;
  setSearchTerm: (term: string) => void;
  setShiftId: (shiftId?: string) => void;

  openDetail: (order: OrderRecord) => void;
  closeDetail: () => void;

  openVoidDialog: (order: OrderRecord) => void;
  closeVoidDialog: () => void;

  setReprintOrder: (order: OrderRecord | null) => void;
}

export function getOrderRangeKey(
  dateRange: OrdersDateRange,
  customDate: string
): string {
  return dateRange === "custom" ? `custom:${customDate}` : dateRange;
}

let activeOrdersRequestId = 0;

export const useOrderStore = create<OrderState>((set, get) => ({
  orders: [],
  ordersByRangeKey: {},
  isLoading: false,
  isFetchingRange: false,
  lastFetchedAt: 0,
  filters: {
    dateRange: "today",
    customDate: toLocalDateInputValue(),
    paymentMethod: "all",
    status: "all",
    searchTerm: "",
    shiftId: undefined,
  },

  selectedOrderForDetail: null,
  orderForVoid: null,
  orderForReprint: null,

  loadOrders: async (forceRefresh = false) => {
    const { filters, ordersByRangeKey } = get();
    const rangeKey = getOrderRangeKey(filters.dateRange, filters.customDate);
    const cached = ordersByRangeKey[rangeKey];

    if (cached && !forceRefresh && Date.now() - cached.fetchedAt < 45_000) {
      set({
        orders: cached.records,
        isLoading: false,
        isFetchingRange: false,
      });
      return;
    }

    const requestId = ++activeOrdersRequestId;

    // Show cached records immediately if available while refreshing quietly,
    // or show loading indicator when switching to an uncached date range.
    if (cached) {
      set({
        orders: cached.records,
        isLoading: false,
        isFetchingRange: true,
      });
    } else {
      set({
        isLoading: true,
        isFetchingRange: true,
      });
    }

    try {
      const bounds =
        filters.dateRange === "all"
          ? undefined
          : getOrderRangeBounds(filters.dateRange, filters.customDate);

      const records = await ordersApi.fetchOrders(bounds);
      const now = Date.now();

      set((state) => {
        const nextCache: Record<string, CachedOrderRange> = {
          ...state.ordersByRangeKey,
          [rangeKey]: { records, fetchedAt: now },
        };

        const currentKey = getOrderRangeKey(
          state.filters.dateRange,
          state.filters.customDate
        );
        const isLatestActive =
          requestId === activeOrdersRequestId && currentKey === rangeKey;

        if (!isLatestActive) {
          return { ordersByRangeKey: nextCache };
        }

        const updatedDetail = state.selectedOrderForDetail
          ? records.find((o) => o.id === state.selectedOrderForDetail!.id) ??
            state.selectedOrderForDetail
          : null;
        const updatedReprint = state.orderForReprint
          ? records.find((o) => o.id === state.orderForReprint!.id) ??
            state.orderForReprint
          : null;

        return {
          orders: records,
          ordersByRangeKey: nextCache,
          isLoading: false,
          isFetchingRange: false,
          lastFetchedAt: now,
          selectedOrderForDetail: updatedDetail,
          orderForReprint: updatedReprint,
        };
      });
    } catch (err) {
      console.error("[useOrderStore] loadOrders failed:", err);
      if (requestId === activeOrdersRequestId) {
        set({ isLoading: false, isFetchingRange: false });
      }
    }
  },

  markOrderCancelled: (orderId, reason) =>
    set((state) => {
      const updateOrder = (o: OrderRecord): OrderRecord => {
        if (o.id !== orderId) return o;
        const cancelNote = reason ? `[ຍົກເລີກບິນ]: ${reason}` : "[ຍົກເລີກບິນ]";
        return {
          ...o,
          status: "cancelled",
          notes: o.notes ? `${o.notes}\n${cancelNote}` : cancelNote,
        };
      };

      const nextOrdersByRangeKey: Record<string, CachedOrderRange> = {};
      for (const [k, entry] of Object.entries(state.ordersByRangeKey)) {
        nextOrdersByRangeKey[k] = {
          ...entry,
          records: entry.records.map(updateOrder),
        };
      }

      return {
        orders: state.orders.map(updateOrder),
        ordersByRangeKey: nextOrdersByRangeKey,
        selectedOrderForDetail: state.selectedOrderForDetail
          ? updateOrder(state.selectedOrderForDetail)
          : null,
        orderForReprint: state.orderForReprint
          ? updateOrder(state.orderForReprint)
          : null,
      };
    }),

  setDateRange: (range) => {
    if (range === "custom") {
      get().setCustomDate(get().filters.customDate || toLocalDateInputValue());
      return;
    }
    set((state) => ({ filters: { ...state.filters, dateRange: range } }));
    get().loadOrders();
  },

  setCustomDate: (dateStr) => {
    set((state) => ({
      filters: {
        ...state.filters,
        dateRange: "custom",
        customDate: dateStr,
      },
    }));
    get().loadOrders();
  },

  setPaymentMethod: (method) =>
    set((state) => ({ filters: { ...state.filters, paymentMethod: method } })),

  setStatus: (status) =>
    set((state) => ({ filters: { ...state.filters, status: status } })),

  setSearchTerm: (term) =>
    set((state) => ({ filters: { ...state.filters, searchTerm: term } })),

  setShiftId: (shiftId) =>
    set((state) => ({ filters: { ...state.filters, shiftId } })),

  openDetail: (order) => set({ selectedOrderForDetail: order }),
  closeDetail: () => set({ selectedOrderForDetail: null }),

  openVoidDialog: (order) => set({ orderForVoid: order }),
  closeVoidDialog: () => set({ orderForVoid: null }),

  setReprintOrder: (order) => set({ orderForReprint: order }),
}));
