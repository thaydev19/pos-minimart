// ============================================================================
// Dashboard Store: State Management for Metrics, Charts & Alerts
// ============================================================================

import { create } from "zustand";
import {
  DashboardTimeRange,
  DashboardKPIs,
  RevenueTimeSeriesPoint,
  PaymentMethodBreakdown,
  TopSellingProduct,
  DashboardStockAlert,
  DashboardRecentOrder,
} from "../types/dashboard.types";
import { dashboardApi, DashboardStatsPayload } from "../api/dashboard.api";
import { toLocalDateInputValue } from "@/utils/dateRange.util";

interface DashboardState {
  timeRange: DashboardTimeRange;
  customDate: string;
  kpis: DashboardKPIs | null;
  revenueSeries: RevenueTimeSeriesPoint[];
  paymentBreakdown: PaymentMethodBreakdown | null;
  topProducts: TopSellingProduct[];
  stockAlerts: DashboardStockAlert[];
  recentOrders: DashboardRecentOrder[];
  isLoading: boolean;
  cacheByRange: Record<
    string,
    { data: DashboardStatsPayload; fetchedAt: number }
  >;

  // Actions
  loadDashboardStats: (forceRefresh?: boolean) => Promise<void>;
  setTimeRange: (range: DashboardTimeRange) => void;
  setCustomDate: (dateStr: string) => void;
}

function getCacheKey(range: DashboardTimeRange, customDate: string): string {
  return range === "custom" ? `custom:${customDate}` : range;
}

export const useDashboardStore = create<DashboardState>((set, get) => ({
  timeRange: "today",
  customDate: toLocalDateInputValue(),
  kpis: null,
  revenueSeries: [],
  paymentBreakdown: null,
  topProducts: [],
  stockAlerts: [],
  recentOrders: [],
  isLoading: false,
  cacheByRange: {},

  loadDashboardStats: async (forceRefresh = false) => {
    const range = get().timeRange;
    const customDate = get().customDate;
    const cacheKey = getCacheKey(range, customDate);
    const cached = get().cacheByRange[cacheKey];

    if (cached) {
      const isFresh = !forceRefresh && Date.now() - cached.fetchedAt < 45_000;
      set({
        kpis: cached.data.kpis,
        revenueSeries: cached.data.revenueSeries,
        paymentBreakdown: cached.data.paymentBreakdown,
        topProducts: cached.data.topProducts,
        stockAlerts: cached.data.stockAlerts,
        recentOrders: cached.data.recentOrders,
        isLoading: !isFresh,
      });

      if (isFresh) {
        return;
      }
    } else {
      // Uncached range: signal loading immediately so slow networks clearly show updating state
      set({ isLoading: true });
    }

    try {
      const data = await dashboardApi.fetchDashboardStats(range, customDate);
      set((state) => ({
        cacheByRange: {
          ...state.cacheByRange,
          [cacheKey]: { data, fetchedAt: Date.now() },
        },
        ...(getCacheKey(state.timeRange, state.customDate) === cacheKey
          ? {
              kpis: data.kpis,
              revenueSeries: data.revenueSeries,
              paymentBreakdown: data.paymentBreakdown,
              topProducts: data.topProducts,
              stockAlerts: data.stockAlerts,
              recentOrders: data.recentOrders,
              isLoading: false,
            }
          : {}),
      }));
    } catch (err) {
      console.error("[useDashboardStore] loadDashboardStats failed:", err);
      if (getCacheKey(get().timeRange, get().customDate) === cacheKey) {
        set({ isLoading: false });
      }
    }
  },

  setTimeRange: (range) => {
    set({ timeRange: range });
    get().loadDashboardStats();
  },

  setCustomDate: (dateStr) => {
    set({ timeRange: "custom", customDate: dateStr });
    get().loadDashboardStats();
  },
}));

