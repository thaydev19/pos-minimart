// ============================================================================
// Order Store: State Management for Order Filters, Details & Void Modal
// ============================================================================

import { create } from "zustand";
import { OrderRecord, OrdersFilter, OrdersDateRange } from "../types/order.types";
import { ordersApi } from "../api/orders.api";
import { parseLocalDateBounds, toLocalDateInputValue } from "@/utils/dateRange.util";

interface OrderState {
  orders: OrderRecord[];
  customOrdersByDate: Record<string, OrderRecord[]>;
  isLoading: boolean;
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

export const useOrderStore = create<OrderState>((set, get) => ({
  orders: [],
  customOrdersByDate: {},
  isLoading: false,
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
    const { orders, lastFetchedAt } = get();
    const isFresh =
      !forceRefresh &&
      lastFetchedAt > 0 &&
      Date.now() - lastFetchedAt < 45_000;
    if (isFresh) return;

    if (lastFetchedAt === 0 && orders.length === 0) {
      set({ isLoading: true });
    }

    // Fetch authoritative orders (falls back to Dexie automatically only on network error)
    try {
      const { filters } = get();
      const customBounds =
        filters.dateRange === "custom"
          ? parseLocalDateBounds(filters.customDate)
          : null;

      const [records, customRecords] = await Promise.all([
        ordersApi.fetchOrders(),
        customBounds ? ordersApi.fetchOrders(customBounds) : Promise.resolve(null),
      ]);

      set((state) => ({
        orders: records,
        customOrdersByDate:
          customRecords && filters.dateRange === "custom"
            ? { ...state.customOrdersByDate, [filters.customDate]: customRecords }
            : state.customOrdersByDate,
        isLoading: false,
        lastFetchedAt: Date.now(),
      }));

      const lookupSource = customRecords || records;
      // Refresh detail / reprint views if open
      const currentDetail = get().selectedOrderForDetail;
      if (currentDetail) {
        const updated = lookupSource.find((o) => o.id === currentDetail.id);
        if (updated) set({ selectedOrderForDetail: updated });
      }
      const currentReprint = get().orderForReprint;
      if (currentReprint) {
        const updated = lookupSource.find((o) => o.id === currentReprint.id);
        if (updated) set({ orderForReprint: updated });
      }
    } catch (err) {
      console.error("[useOrderStore] loadOrders failed:", err);
      set({ isLoading: false });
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

      const nextCustomByDate: Record<string, OrderRecord[]> = {};
      for (const [k, arr] of Object.entries(state.customOrdersByDate)) {
        nextCustomByDate[k] = arr.map(updateOrder);
      }

      return {
        orders: state.orders.map(updateOrder),
        customOrdersByDate: nextCustomByDate,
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
  },

  setCustomDate: (dateStr) => {
    set((state) => ({
      filters: {
        ...state.filters,
        dateRange: "custom",
        customDate: dateStr,
      },
    }));

    const bounds = parseLocalDateBounds(dateStr);
    if (!bounds) return;

    ordersApi
      .fetchOrders(bounds)
      .then((records) => {
        set((state) => ({
          customOrdersByDate: {
            ...state.customOrdersByDate,
            [dateStr]: records,
          },
        }));
      })
      .catch((err) => {
        console.warn("[useOrderStore] setCustomDate fetch failed:", err);
      });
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

