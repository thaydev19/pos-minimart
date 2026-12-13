"use client";

// ============================================================================
// Global Hardware Barcode Scanner Hook for Retail POS Terminal (Laos)
// Detects high-speed barcode gun bursts (< 35ms/char + Enter)
// Web Audio API feedback (Success Beep & Error Buzz)
// ============================================================================

import { useEffect, useRef } from "react";
import {
  normalizeBarcodeInput,
  getHardwareBarcodeChar,
} from "@/utils/normalizeBarcodeInput";
import { usePosStore } from "../stores/pos.store";
import { matchCatalogBarcode } from "../utils/pos.util";

/**
 * Native Web Audio synthesizer for instant POS hardware sound feedback
 * Works 100% offline without external audio files
 */
export class PosAudioBeep {
  private static ctx: AudioContext | null = null;

  private static getContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  /**
   * Crisp, high-frequency pleasant beep (1200Hz, ~85ms)
   */
  static playSuccess() {
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(1200, now);

      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.085);
    } catch {}
  }

  /**
   * Low-frequency double warning buzz (220Hz saw, ~180ms)
   */
  static playError() {
    try {
      const ctx = this.getContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.setValueAtTime(160, now + 0.08);

      gain.gain.setValueAtTime(0.25, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.18);
    } catch {}
  }
}

interface UseGlobalBarcodeScannerProps {
  onScanSuccess?: (productName: string, qty: number) => void;
  onScanError?: (barcode: string) => void;
  enabled?: boolean;
}

const BURST_MAX_GAP_MS = 100;
const ENTER_MAX_GAP_MS = 250;

export function useGlobalBarcodeScanner({
  onScanSuccess,
  onScanError,
  enabled = true,
}: UseGlobalBarcodeScannerProps = {}) {
  const addToCart = usePosStore((s) => s.addToCart);

  const bufferRef = useRef<string>("");
  const lastKeyTimeRef = useRef<number>(0);
  const onScanSuccessRef = useRef(onScanSuccess);
  const onScanErrorRef = useRef(onScanError);

  useEffect(() => {
    onScanSuccessRef.current = onScanSuccess;
    onScanErrorRef.current = onScanError;
  }, [onScanSuccess, onScanError]);

  const processScannedBarcode = (rawInput: string) => {
    const trimmed = rawInput.trim();
    if (!trimmed || trimmed.length < 2) return;

    const currentProducts = usePosStore.getState().products;
    const result = matchCatalogBarcode(currentProducts, trimmed);

    if (result.matched) {
      addToCart(result.product, result.unit, result.quantity, result.customPrice);
      PosAudioBeep.playSuccess();
      onScanSuccessRef.current?.(result.product.name_lo, result.displayQty);
    } else {
      PosAudioBeep.playError();
      onScanErrorRef.current?.(result.normalizedBarcode);
    }
  };

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement as HTMLElement | null;

      // Check if user is actively typing in a modal or non-POS input
      const isInsideModal = Boolean(activeEl?.closest('[role="dialog"]') || activeEl?.closest(".modal-container"));
      if (isInsideModal) {
        bufferRef.current = "";
        return;
      }

      const isScannerInput = activeEl?.getAttribute("data-scanner-input") === "true";

      // If typing in another normal input that is NOT the main POS search, ignore
      const isOtherInput =
        Boolean(activeEl) &&
        !isScannerInput &&
        (activeEl!.tagName === "TEXTAREA" ||
          activeEl!.tagName === "SELECT" ||
          activeEl!.isContentEditable ||
          activeEl!.tagName === "INPUT");

      const currentTime = performance.now();
      const timeDiff = currentTime - lastKeyTimeRef.current;
      lastKeyTimeRef.current = currentTime;

      // Handle Enter (Hardware barcode gun end burst character)
      if (e.key === "Enter" || e.code === "Enter" || e.code === "NumpadEnter") {
        const minBurstLen = isScannerInput ? 3 : 2;
        if (bufferRef.current.length >= minBurstLen && timeDiff <= ENTER_MAX_GAP_MS) {
          e.preventDefault();
          e.stopPropagation();
          const clean = normalizeBarcodeInput(bufferRef.current);
          bufferRef.current = "";
          processScannedBarcode(clean);
          return;
        }
        bufferRef.current = "";
        return;
      }

      // Ignore modifier combinations (Ctrl/Alt/Meta)
      if (e.ctrlKey || e.altKey || e.metaKey) {
        return;
      }

      // Decode physical key position (immune to keyboard language, Shift or CapsLock)
      const char = getHardwareBarcodeChar(e);
      if (char === null) {
        return;
      }

      if (timeDiff > BURST_MAX_GAP_MS) {
        // Start a fresh scan burst only outside non-scanner inputs
        bufferRef.current = !isOtherInput ? char : "";
      } else if (bufferRef.current.length > 0 || !isOtherInput) {
        bufferRef.current += char;
      }
    };

    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [enabled, addToCart]);

  return {
    processScannedBarcode,
    playSuccessSound: () => PosAudioBeep.playSuccess(),
    playErrorSound: () => PosAudioBeep.playError(),
  };
}

