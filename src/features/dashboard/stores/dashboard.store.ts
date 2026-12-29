// ============================================================================
// Dashboard Store: Fast Per-Range Fetching & Superset Instant Slicing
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
import { getDateBoundsForRange } from "../utils/dashboard.util";
import { toLocalDateInputValue } from "@/utils/dateRange.util";

interface CachedDashboardRange {
  data: DashboardStatsPayload;
  rawOrders: any[];
  fetchedAt: number;
}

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
  cacheByRange: Record<string, CachedDashboardRange>;

  // Actions
  loadDashboardStats: (forceRefresh?: boolean) => Promise<void>;
  setTimeRange: (range: DashboardTimeRange) => void;
  setCustomDate: (dateStr: string) => void;
}

const CACHE_TTL_MS = 60_000;
let activeDashboardRequestId = 0;

function getCacheKey(range: DashboardTimeRange, customDate: string): string {
  return range === "custom" ? `custom:${customDate}` : range;
}

function tryBuildFromCoveringSuperset(
  cacheByRange: Record<string, CachedDashboardRange>,
  range: DashboardTimeRange,
  customDate: string
): CachedDashboardRange | null {
  const now = Date.now();
  const targetBounds = getDateBoundsForRange(range, customDate);
  const targetStartMs = targetBounds.start.getTime();
  const targetEndMs = targetBounds.end?.getTime();

  const supersetKeys: DashboardTimeRange[] = ["week", "month"];
  for (const key of supersetKeys) {
    const entry = cacheByRange[key];
    if (!entry || entry.rawOrders.length === 0 || now - entry.fetchedAt >= CACHE_TTL_MS) {
      continue;
    }
    const candBounds = getDateBoundsForRange(key);
    if (candBounds.start.getTime() <= targetStartMs) {
      const slicedOrders = entry.rawOrders.filter((o) => {
        const t = new Date(o.offline_created_at).getTime();
        if (t < targetStartMs) return false;
        if (targetEndMs !== undefined && t >= targetEndMs) return false;
        return true;
      });
      const stats = dashboardApi.buildSnapshotFromOrders(slicedOrders, range);
      if (stats) {
        return {
          data: stats,
          rawOrders: slicedOrders,
          fetchedAt: entry.fetchedAt,
        };
      }
    }
  }

  return null;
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

    // 1. Direct fresh cache hit -> instant 0ms switch
    if (cached && !forceRefresh && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
      set({
        kpis: cached.data.kpis,
        revenueSeries: cached.data.revenueSeries,
        paymentBreakdown: cached.data.paymentBreakdown,
        topProducts: cached.data.topProducts,
        stockAlerts: cached.data.stockAlerts,
        recentOrders: cached.data.recentOrders,
        isLoading: false,
      });
      return;
    }

    // 2. Covered by an already-loaded wider range (e.g. 30d or 7d already cached -> Today/Yesterday/7d instant!)
    if (!forceRefresh) {
      const derived = tryBuildFromCoveringSuperset(
        get().cacheByRange,
        range,
        customDate
      );
      if (derived) {
        set((state) => ({
          cacheByRange: {
            ...state.cacheByRange,
            [cacheKey]: derived,
          },
          kpis: derived.data.kpis,
          revenueSeries: derived.data.revenueSeries,
          paymentBreakdown: derived.data.paymentBreakdown,
          topProducts: derived.data.topProducts,
          stockAlerts: derived.data.stockAlerts,
          recentOrders: derived.data.recentOrders,
          isLoading: false,
        }));
        return;
      }
    }

    const requestId = ++activeDashboardRequestId;

    if (cached) {
      set({
        kpis: cached.data.kpis,
        revenueSeries: cached.data.revenueSeries,
        paymentBreakdown: cached.data.paymentBreakdown,
        topProducts: cached.data.topProducts,
        stockAlerts: cached.data.stockAlerts,
        recentOrders: cached.data.recentOrders,
        isLoading: true,
      });
    } else {
      set({ isLoading: true });
    }

    try {
      const { stats, rawOrders } = await dashboardApi.fetchDashboardStatsWithRaw(
        range,
        customDate,
        forceRefresh
      );
      const now = Date.now();

      set((state) => {
        const nextCache: Record<string, CachedDashboardRange> = {
          ...state.cacheByRange,
          [cacheKey]: { data: stats, rawOrders, fetchedAt: now },
        };

        const isLatestActive =
          requestId === activeDashboardRequestId &&
          getCacheKey(state.timeRange, state.customDate) === cacheKey;

        return {
          cacheByRange: nextCache,
          ...(isLatestActive
            ? {
                kpis: stats.kpis,
                revenueSeries: stats.revenueSeries,
                paymentBreakdown: stats.paymentBreakdown,
                topProducts: stats.topProducts,
                stockAlerts: stats.stockAlerts,
                recentOrders: stats.recentOrders,
                isLoading: false,
              }
            : {}),
        };
      });
    } catch (err) {
      console.error("[useDashboardStore] loadDashboardStats failed:", err);
      if (
        requestId === activeDashboardRequestId &&
        getCacheKey(get().timeRange, get().customDate) === cacheKey
      ) {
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
