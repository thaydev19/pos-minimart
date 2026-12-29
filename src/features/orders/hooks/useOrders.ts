"use client";

// ============================================================================
// Order Hooks: Order Queries, Multi-Filter Pipeline & KPI Calculations
// ============================================================================

import { useEffect, useMemo } from "react";
import { useOrderStore, getOrderRangeKey } from "../stores/order.store";
import { filterOrdersByDateRange, computeOrderKPIs } from "../utils/order.util";

export function useOrders() {
  const orders = useOrderStore((s) => s.orders);
  const ordersByRangeKey = useOrderStore((s) => s.ordersByRangeKey);
  const isLoading = useOrderStore((s) => s.isLoading);
  const isFetchingRange = useOrderStore((s) => s.isFetchingRange);
  const filters = useOrderStore((s) => s.filters);
  const loadOrders = useOrderStore((s) => s.loadOrders);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const activeRangeKey = getOrderRangeKey(filters.dateRange, filters.customDate);
  const sourceOrders = ordersByRangeKey[activeRangeKey]?.records ?? orders;

  const filteredOrders = useMemo(() => {
    // 1. Date Range
    let result = filterOrdersByDateRange(
      sourceOrders,
      filters.dateRange,
      filters.customDate
    );

    // 2. Shift Filter
    if (filters.shiftId) {
      result = result.filter((o) => o.shift_id === filters.shiftId);
    }

    // 3. Payment Method
    const paymentFilter = filters.paymentMethod;
    if (paymentFilter !== "all") {
      result = result.filter((o) => {
        if (paymentFilter === "lao_qr" || paymentFilter === "transfer") {
          return (
            o.payment_method === "transfer" ||
            (o.payment_method as string) === "lao_qr" ||
            o.payment_method === "mixed"
          );
        }
        return o.payment_method === "cash" || o.payment_method === "mixed";
      });
    }

    // 4. Status
    if (filters.status !== "all") {
      result = result.filter((o) => o.status === filters.status);
    }

    // 5. Search Query
    if (filters.searchTerm.trim()) {
      const q = filters.searchTerm.toLowerCase();
      result = result.filter(
        (o) =>
          o.order_number.toLowerCase().includes(q) ||
          (o.cashier_name && o.cashier_name.toLowerCase().includes(q)) ||
          o.items?.some((i) => i.product_name?.toLowerCase().includes(q))
      );
    }

    return result;
  }, [sourceOrders, filters]);

  const kpis = useMemo(() => computeOrderKPIs(filteredOrders), [filteredOrders]);

  return {
    orders: filteredOrders,
    totalCount: sourceOrders.length,
    kpis,
    isLoading,
    isFetchingRange,
    refresh: loadOrders,
  };
}

