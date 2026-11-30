"use client";

// ============================================================================
// Order Mutations Hook: Void Order with PIN Check & Inventory Restoral
// Zero Emojis - Enterprise Cache Invalidation
// ============================================================================

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useOrderStore } from "../stores/order.store";
import { ordersApi } from "../api/orders.api";
import { VoidOrderInput } from "../types/order.types";
import { invalidateOrders, invalidateProductsAndInventory } from "@/constants/queryKeys";

export function useOrderMutations() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const loadOrders = useOrderStore((s) => s.loadOrders);
  const markOrderCancelled = useOrderStore((s) => s.markOrderCancelled);
  const closeVoidDialog = useOrderStore((s) => s.closeVoidDialog);

  const voidOrder = async (input: VoidOrderInput): Promise<boolean> => {
    setIsSubmitting(true);
    setErrorMessage(null);
    const targetOrderNumber = useOrderStore.getState().orderForVoid?.order_number;

    try {
      await ordersApi.voidOrder(input);
      markOrderCancelled(input.order_id, input.reason);
      closeVoidDialog();
      toast.success(
        targetOrderNumber
          ? `ຍົກເລີກບິນ #${targetOrderNumber} ແລະ ຄືນສະຕັອກສຳເລັດແລ້ວ`
          : "ຍົກເລີກບິນ ແລະ ຄືນສະຕັອກສຳເລັດແລ້ວ"
      );

      await Promise.all([
        loadOrders(true),
        invalidateOrders(queryClient),
        invalidateProductsAndInventory(queryClient),
      ]);
      return true;
    } catch (err: any) {
      const msg = err.message || "ຍົກເລີກບິນບໍ່ສຳເລັດ";
      setErrorMessage(msg);
      toast.error(msg);
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    isSubmitting,
    errorMessage,
    voidOrder,
    clearError: () => setErrorMessage(null),
  };
}
