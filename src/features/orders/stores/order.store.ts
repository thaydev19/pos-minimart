// ============================================================================
// Order Store: Fast Per-Range Fetching, Superset Instant Slicing & Lazy Detail
// ============================================================================

import { create } from "zustand";
import { OrderRecord, OrdersFilter, OrdersDateRange } from "../types/order.types";
import { ordersApi } from "../api/orders.api";
import { filterOrdersByDateRange, getOrderRangeBounds } from "../utils/order.util";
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
  isLoadingDetail: boolean;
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

const CACHE_TTL_MS = 60_000;
let activeOrdersRequestId = 0;

/**
 * Checks if a larger already-cached range (e.g. "all", "month", "week") fully
 * covers the requested date range so tab switching can resolve in 0ms offline/locally.
 */
function findCoveringCachedSuperset(
  cache: Record<string, CachedOrderRange>,
  range: OrdersDateRange,
  customDate: string
): CachedOrderRange | null {
  const now = Date.now();
  const isFresh = (entry?: CachedOrderRange): entry is CachedOrderRange =>
    Boolean(entry && now - entry.fetchedAt < CACHE_TTL_MS);

  if (isFresh(cache.all)) {
    return cache.all;
  }

  if (range === "all") return null;

  const targetBounds = getOrderRangeBounds(range, customDate);
  const targetStartMs = targetBounds.start?.getTime();
  if (targetStartMs === undefined) return null;

  const candidates: Array<{ key: "week" | "month"; bounds: { start?: Date } }> = [
    { key: "week", bounds: getOrderRangeBounds("week") },
    { key: "month", bounds: getOrderRangeBounds("month") },
  ];

  for (const cand of candidates) {
    const entry = cache[cand.key];
    const candStartMs = cand.bounds.start?.getTime();
    if (isFresh(entry) && candStartMs !== undefined && candStartMs <= targetStartMs) {
      return entry;
    }
  }

  return null;
}

export const useOrderStore = create<OrderState>((set, get) => ({
  orders: [],
  ordersByRangeKey: {},
  isLoading: false,
  isFetchingRange: false,
  isLoadingDetail: false,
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

    // 1. Direct fresh cache hit -> instant 0ms switch
    if (cached && !forceRefresh && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
      set({
        orders: cached.records,
        isLoading: false,
        isFetchingRange: false,
      });
      return;
    }

    // 2. Covered by an already-fetched wider range (e.g. Month/All already loaded -> Today/Yesterday/7d is instant!)
    if (!forceRefresh) {
      const superset = findCoveringCachedSuperset(
        ordersByRangeKey,
        filters.dateRange,
        filters.customDate
      );
      if (superset) {
        const sliced = filterOrdersByDateRange(
          superset.records,
          filters.dateRange,
          filters.customDate
        );
        set((state) => ({
          orders: sliced,
          ordersByRangeKey: {
            ...state.ordersByRangeKey,
            [rangeKey]: { records: sliced, fetchedAt: superset.fetchedAt },
          },
          isLoading: false,
          isFetchingRange: false,
        }));
        return;
      }
    }

    const requestId = ++activeOrdersRequestId;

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
          ? (() => {
              const match = records.find((o) => o.id === state.selectedOrderForDetail!.id);
              if (!match) return state.selectedOrderForDetail;
              // Preserve already-fetched full items on the open modal
              return state.selectedOrderForDetail!.items_loaded
                ? { ...match, items: state.selectedOrderForDetail!.items, items_loaded: true }
                : match;
            })()
          : null;
        const updatedReprint = state.orderForReprint
          ? (() => {
              const match = records.find((o) => o.id === state.orderForReprint!.id);
              if (!match) return state.orderForReprint;
              return state.orderForReprint!.items_loaded
                ? { ...match, items: state.orderForReprint!.items, items_loaded: true }
                : match;
            })()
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

  openDetail: (order) => {
    set({ selectedOrderForDetail: order });
    if (order.items_loaded || (order.items && order.items.length > 0)) return;

    set({ isLoadingDetail: true });
    ordersApi
      .getOrderById(order.id)
      .then((full) => {
        if (!full) return;
        const enriched: OrderRecord = { ...full, items_loaded: true };
        set((state) => ({
          selectedOrderForDetail:
            state.selectedOrderForDetail?.id === order.id
              ? enriched
              : state.selectedOrderForDetail,
          orders: state.orders.map((o) => (o.id === order.id ? enriched : o)),
          isLoadingDetail: false,
        }));
      })
      .catch(() => {
        set({ isLoadingDetail: false });
      });
  },
  closeDetail: () => set({ selectedOrderForDetail: null, isLoadingDetail: false }),

  openVoidDialog: (order) => set({ orderForVoid: order }),
  closeVoidDialog: () => set({ orderForVoid: null }),

  setReprintOrder: (order) => {
    set({ orderForReprint: order });
    if (!order || order.items_loaded || (order.items && order.items.length > 0)) {
      return;
    }

    ordersApi
      .getOrderById(order.id)
      .then((full) => {
        if (!full) return;
        const enriched: OrderRecord = { ...full, items_loaded: true };
        set((state) => ({
          orderForReprint:
            state.orderForReprint?.id === order.id
              ? enriched
              : state.orderForReprint,
          orders: state.orders.map((o) => (o.id === order.id ? enriched : o)),
        }));
      })
      .catch(() => {});
  },
}));
