"use client";

// ============================================================================
// Barcode Scanner Listener Hook - Handles Fast Hardware Scanners & Lao Trap
// ============================================================================

import { useRef, useState } from "react";
import { usePosStore } from "../stores/pos.store";
import { matchCatalogBarcode } from "../utils/pos.util";

interface UseBarcodeScannerProps {
  onScanSuccess?: (productName: string) => void;
  onScanError?: (barcode: string) => void;
}

export function useBarcodeScanner({
  onScanSuccess,
  onScanError,
}: UseBarcodeScannerProps = {}) {
  const [searchInput, setSearchInput] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const addToCart = usePosStore((s) => s.addToCart);

  const processBarcode = (rawInput: string) => {
    if (!rawInput || rawInput.trim().length === 0) return;

    const currentProducts = usePosStore.getState().products;
    const result = matchCatalogBarcode(currentProducts, rawInput);

    if (result.matched) {
      addToCart(result.product, result.unit, result.quantity, result.customPrice);
      onScanSuccess?.(result.product.name_lo);
      setSearchInput("");
    } else {
      // Global POS Best Practice:
      // When a scanned barcode is not found, clear searchInput so the product catalog
      // returns to its full list and the cashier is not stuck on a blank screen.
      onScanError?.(result.normalizedBarcode);
      setSearchInput("");
    }
  };

  const handleManualSearch = (term: string) => {
    processBarcode(term);
  };

  const focusScanner = () => {
    inputRef.current?.focus();
    inputRef.current?.select();
  };

  return {
    searchInput,
    setSearchInput,
    inputRef,
    handleManualSearch,
    focusScanner,
  };
}
