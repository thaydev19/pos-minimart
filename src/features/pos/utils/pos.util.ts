// ============================================================================
// POS Calculation Utilities & FEFO Allocator
// ============================================================================

import { CartItem, PosTotals, ProductWithDetails } from "../types/pos.types";
import { LocalProductBatch, LocalProductUnit } from "@/apis/offline-db";
import { calculateCartTotals } from "@/utils/math.util";
import {
  normalizeBarcodeInput,
  parseBarcodeMultiplier,
} from "@/utils/normalizeBarcodeInput";
import { parseEan13ScaleBarcode } from "@/utils/ean13Parser";

/**
 * Computes complete POS totals and returns stable PosTotals object
 */
export function computePosTotals(
  cart: CartItem[],
  orderDiscountFixed: number = 0,
  vatRatePercent: number = 0
): PosTotals {
  const totals = calculateCartTotals(cart, orderDiscountFixed, vatRatePercent);
  const totalItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return {
    ...totals,
    totalItemCount,
  };
}

/**
 * Allocates product batch using FEFO (First Expired, First Out)
 */
export function allocateFefoBatch(
  batches: LocalProductBatch[] = [],
  warningDays: number = 15
): {
  allocatedBatch?: LocalProductBatch;
  isNearExpiry: boolean;
  isExpired: boolean;
} {
  if (!batches || batches.length === 0) {
    return { isNearExpiry: false, isExpired: false };
  }

  // Sort by expiry_date ascending
  const sorted = [...batches].sort(
    (a, b) => new Date(a.expiry_date).getTime() - new Date(b.expiry_date).getTime()
  );

  const allocatedBatch = sorted.find((b) => b.quantity_on_hand > 0) || sorted[0];

  let isNearExpiry = false;
  let isExpired = false;

  if (allocatedBatch) {
    const today = new Date();
    const expDate = new Date(allocatedBatch.expiry_date);
    const daysDiff = Math.ceil((expDate.getTime() - today.getTime()) / (1000 * 3600 * 24));

    if (daysDiff <= 0) {
      isExpired = true;
    } else if (daysDiff <= warningDays || allocatedBatch.is_clearance) {
      isNearExpiry = true;
    }
  }

  return {
    allocatedBatch,
    isNearExpiry,
    isExpired,
  };
}

/**
 * Rounds Lao Kip currency amount to physical currency multiples (500₭ or 1,000₭).
 * In Laos retail cash transactions, denominations under 500₭ are not in physical circulation.
 * Particularly essential for fresh produce / scale items (ຊັ່ງກິໂລ) or percentage discounts.
 *
 * @param amount Total amount to round
 * @param step Rounding step (default 500, can be 1000)
 * @param mode Rounding mode: 'round' (nearest), 'ceil' (up), 'floor' (down)
 */
export function roundToLaoKip(
  amount: number,
  step: 500 | 1000 = 500,
  mode: "round" | "ceil" | "floor" = "round"
): number {
  if (!amount || amount <= 0) return 0;
  if (mode === "ceil") {
    return Math.ceil(amount / step) * step;
  }
  if (mode === "floor") {
    return Math.floor(amount / step) * step;
  }
  return Math.round(amount / step) * step;
}

function cleanStoredBarcode(code?: string | null): string {
  return (code || "").trim().replace(/\s+/g, "").toUpperCase();
}

export type CatalogBarcodeMatch =
  | {
      matched: true;
      product: ProductWithDetails;
      unit?: LocalProductUnit;
      quantity: number;
      customPrice?: number;
      displayQty: number;
      normalizedBarcode: string;
    }
  | {
      matched: false;
      normalizedBarcode: string;
    };

/**
 * Resolves a raw scanner/search barcode against the POS catalog, handling multiplier
 * syntax (e.g. "5*barcode"), weighing-scale EAN-13 codes (20-29), unit barcodes,
 * stored whitespace/case differences, and EAN-13/UPC-A leading-zero parity.
 */
export function matchCatalogBarcode(
  products: ProductWithDetails[],
  rawInput: string
): CatalogBarcodeMatch {
  const { quantity, barcode: cleanedBarcode } = parseBarcodeMultiplier(rawInput);
  const normalizedBarcode = normalizeBarcodeInput(cleanedBarcode);
  const targetCode = cleanStoredBarcode(normalizedBarcode);

  if (!targetCode) {
    return { matched: false, normalizedBarcode };
  }

  // 1. Fresh / Weighing scale EAN-13 barcode: Prefix 20-29
  const scaleInfo = parseEan13ScaleBarcode(normalizedBarcode);
  if (scaleInfo.isScaleBarcode) {
    const scalePlu = scaleInfo.itemPlu.toUpperCase();
    const matchedScaleProd = products.find((p) => {
      if (!p.is_weighing) return false;
      const prodCode = cleanStoredBarcode(p.barcode);
      return prodCode === scalePlu || prodCode.endsWith(scalePlu);
    });

    if (matchedScaleProd) {
      if (scaleInfo.weightKg) {
        return {
          matched: true,
          product: matchedScaleProd,
          quantity: scaleInfo.weightKg,
          displayQty: scaleInfo.weightKg,
          normalizedBarcode,
        };
      }
      if (scaleInfo.priceLak) {
        const calculatedQty = scaleInfo.priceLak / matchedScaleProd.selling_price;
        return {
          matched: true,
          product: matchedScaleProd,
          quantity: parseFloat(calculatedQty.toFixed(3)),
          customPrice: scaleInfo.priceLak,
          displayQty: 1,
          normalizedBarcode,
        };
      }
    }
  }

  // Build candidate codes: exact normalized code first, plus UPC-A/EAN-13 leading-zero fallback
  const candidates = [targetCode];
  if (/^\d+$/.test(targetCode)) {
    if (targetCode.length === 13 && targetCode.startsWith("0")) {
      candidates.push(targetCode.slice(1));
    } else if (targetCode.length === 12) {
      candidates.push(`0${targetCode}`);
    }
  }

  for (const candidate of candidates) {
    for (const p of products) {
      const matchedUnit = p.units?.find((u) => cleanStoredBarcode(u.barcode) === candidate);
      if (matchedUnit) {
        return {
          matched: true,
          product: p,
          unit: matchedUnit,
          quantity,
          displayQty: quantity,
          normalizedBarcode,
        };
      }
      if (cleanStoredBarcode(p.barcode) === candidate) {
        return {
          matched: true,
          product: p,
          quantity,
          displayQty: quantity,
          normalizedBarcode,
        };
      }
    }
  }

  return { matched: false, normalizedBarcode };
}


