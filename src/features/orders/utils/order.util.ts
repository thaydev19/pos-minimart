// ============================================================================
// Order Utilities: Date Range Filtering, KPI Aggregation & Receipt Formatting
// ============================================================================

import { OrderRecord, OrderKPIs, OrdersDateRange } from "../types/order.types";
import { getDateRangeBounds } from "@/utils/dateRange.util";

export function getOrderRangeBounds(
  range: OrdersDateRange,
  customDate?: string
): { start?: Date; end?: Date } {
  return getDateRangeBounds(range, {
    customDate,
    weekLookbackDays: 6,
    monthMode: "rolling_30_days",
  });
}

/**
 * Filters orders by date range preset or specific custom date (YYYY-MM-DD).
 */
export function filterOrdersByDateRange(
  orders: OrderRecord[],
  range: OrdersDateRange,
  customDate?: string
): OrderRecord[] {
  if (range === "all") return orders;

  const { start, end } = getOrderRangeBounds(range, customDate);

  const startMs = start?.getTime();
  const endMs = end?.getTime();

  return orders.filter((o) => {
    const time = new Date(o.offline_created_at).getTime();
    if (startMs !== undefined && time < startMs) return false;
    if (endMs !== undefined && time >= endMs) return false;
    return true;
  });
}

/**
 * Computes top summary KPIs for orders (accurately splitting mixed cash + LAO QR orders).
 */
export function computeOrderKPIs(orders: OrderRecord[]): OrderKPIs {
  let totalRevenue = 0;
  let completedOrderCount = 0;
  let cancelledOrderCount = 0;
  let cashRevenue = 0;
  let transferRevenue = 0;

  for (const o of orders) {
    if (o.status === "completed") {
      completedOrderCount++;
      const orderTotal = Number(o.final_total) || 0;
      totalRevenue += orderTotal;

      if (o.payment_method === "cash") {
        cashRevenue += orderTotal;
      } else if (o.payment_method === "mixed") {
        const cashPortion = Math.min(
          orderTotal,
          Math.max(0, Number(o.cash_tendered) || 0)
        );
        cashRevenue += cashPortion;
        transferRevenue += Math.max(0, orderTotal - cashPortion);
      } else if (
        o.payment_method === "transfer" ||
        (o.payment_method as string) === "lao_qr"
      ) {
        transferRevenue += orderTotal;
      }
    } else if (o.status === "cancelled") {
      cancelledOrderCount++;
    }
  }

  const averageOrderValue =
    completedOrderCount > 0 ? Math.round(totalRevenue / completedOrderCount) : 0;

  return {
    totalRevenue,
    completedOrderCount,
    cancelledOrderCount,
    cashRevenue,
    transferRevenue,
    averageOrderValue,
  };
}

/**
 * Formats ISO date time string for retail receipts in Laos.
 */
export function formatReceiptDateTime(isoString: string): string {
  try {
    const date = new Date(isoString);
    return date.toLocaleString("lo-LA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return isoString;
  }
}

