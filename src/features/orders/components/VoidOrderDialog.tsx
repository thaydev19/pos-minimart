"use client";

// ============================================================================
// VoidOrderDialog: Horizontal POS Void Modal (Left: Order Info, Right: PIN Pad)
// Always-visible touch PIN keypad with zero text input friction
// ============================================================================

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  X,
  Ban,
  Lock,
  AlertTriangle,
  RotateCcw,
  Loader2,
  Delete,
  Eye,
  EyeOff,
  Check,
  Receipt,
} from "lucide-react";
import { useOrderStore } from "../stores/order.store";
import { useOrderMutations } from "../hooks/useOrderMutations";
import { VOID_ORDER_REASONS } from "../constants/order.constants";
import { formatLak } from "@/utils/formatLakCurrency";
import { formatReceiptDateTime } from "../utils/order.util";
import { triggerHapticFeedback } from "@/utils/haptics";

const NUMPAD_DIGITS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"];

export function VoidOrderDialog() {
  const orderForVoid = useOrderStore((s) => s.orderForVoid);
  const closeVoidDialog = useOrderStore((s) => s.closeVoidDialog);
  const { voidOrder, isSubmitting, errorMessage, clearError } = useOrderMutations();

  const [selectedReason, setSelectedReason] = useState<string>(
    VOID_ORDER_REASONS[0].label_lo
  );
  const [pin, setPin] = useState<string>("");
  const [showDigits, setShowDigits] = useState<boolean>(true);
  const [notes, setNotes] = useState<string>("");
  const [formError, setFormError] = useState<string | null>(null);

  const notesInputRef = useRef<HTMLInputElement>(null);

  const submitVoid = useCallback(
    async (pinValue: string) => {
      if (!orderForVoid || isSubmitting) return;
      const cleanPin = pinValue.trim();

      if (!cleanPin || cleanPin.length < 4) {
        setFormError("ກະລຸນາກົດລະຫັດ PIN 6 ຫຼັກຢູ່ດ້ານຂວາເພື່ອຢືນຢັນ");
        return;
      }

      setFormError(null);
      clearError();

      const success = await voidOrder({
        order_id: orderForVoid.id,
        reason: selectedReason,
        manager_pin: cleanPin,
        notes: notes.trim() || undefined,
      });

      if (success) {
        setPin("");
        setNotes("");
      } else {
        setPin("");
      }
    },
    [orderForVoid, isSubmitting, selectedReason, notes, voidOrder, clearError]
  );

  const appendDigit = useCallback(
    (digit: string) => {
      if (isSubmitting) return;
      setFormError(null);
      clearError();
      setPin((prev) => {
        if (prev.length >= 6) return prev;
        triggerHapticFeedback(20);
        return prev + digit;
      });
    },
    [isSubmitting, clearError]
  );

  const handleBackspace = useCallback(() => {
    if (isSubmitting) return;
    triggerHapticFeedback(25);
    setFormError(null);
    clearError();
    setPin((prev) => prev.slice(0, -1));
  }, [isSubmitting, clearError]);

  const handleClear = useCallback(() => {
    if (isSubmitting) return;
    triggerHapticFeedback(30);
    setFormError(null);
    clearError();
    setPin("");
  }, [isSubmitting, clearError]);

  // Allow physical USB keyboard input when Notes field is not focused
  useEffect(() => {
    if (!orderForVoid) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement === notesInputRef.current) {
        if (e.key === "Escape") notesInputRef.current?.blur();
        return;
      }

      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        appendDigit(e.key);
      } else if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === "Escape") {
        e.preventDefault();
        if (!isSubmitting) closeVoidDialog();
      } else if (e.key === "Enter" && pin.length >= 4) {
        e.preventDefault();
        submitVoid(pin);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    orderForVoid,
    pin,
    isSubmitting,
    appendDigit,
    handleBackspace,
    closeVoidDialog,
    submitVoid,
  ]);

  if (!orderForVoid) return null;

  const activeError = formError || errorMessage;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 select-none touch-manipulation">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/60 transition-opacity"
        onClick={() => !isSubmitting && closeVoidDialog()}
      />

      {/* Horizontal 2-Column Modal */}
      <div className="relative z-10 w-full max-w-4xl max-h-[92vh] rounded-3xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
        {/* 1. Compact Header */}
        <div className="flex items-center justify-between border-b border-zinc-200/80 bg-rose-50/50 px-5 py-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-rose-600 text-white shadow-xs">
              <Ban className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight truncate">
                ຍົກເລີກບິນ #{orderForVoid.order_number}
              </h3>
              <p className="text-[11px] text-slate-500 truncate">
                ກວດສອບຂໍ້ມູນບິນດ້ານຊ້າຍ ແລ້ວກົດ PIN 6 ຫຼັກດ້ານຂວາເພື່ອຢືນຢັນ
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeVoidDialog}
            disabled={isSubmitting}
            aria-label="ປິດ"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-100/70 hover:text-slate-700 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* 2. Body: Left = Order Info & Reason | Right = Always-Visible PIN Pad */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 sm:gap-5 p-4 sm:p-5 overflow-y-auto overscroll-contain touch-pan-y flex-1 min-h-0">
          {/* LEFT COLUMN: Order Details + Quick Reasons + Note */}
          <div className="md:col-span-7 flex flex-col justify-between gap-3.5">
            {/* Order Summary Card */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
                <div className="flex items-center gap-2 min-w-0">
                  <Receipt className="h-4 w-4 text-slate-500 shrink-0" />
                  <span className="text-xs font-extrabold text-slate-800 truncate">
                    ຂໍ້ມູນບິນທີ່ຈະຍົກເລີກ
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 border border-rose-200 px-2.5 py-0.5 text-[10.5px] font-bold text-rose-700 shrink-0">
                  <RotateCcw className="h-3 w-3" />
                  <span>ຄືນສະຕັອກອັດຕະໂນມັດ</span>
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                <div className="rounded-xl bg-white border border-slate-200/80 px-3 py-2">
                  <div className="text-[10px] font-semibold text-slate-400">ເລກທີບິນ</div>
                  <div className="font-mono font-extrabold text-slate-900 truncate mt-0.5">
                    #{orderForVoid.order_number}
                  </div>
                </div>
                <div className="rounded-xl bg-white border border-slate-200/80 px-3 py-2">
                  <div className="text-[10px] font-semibold text-slate-400">ລາຍການສິນຄ້າ</div>
                  <div className="font-extrabold text-slate-900 mt-0.5">
                    {orderForVoid.items?.length || 0} ລາຍການ
                  </div>
                </div>
                <div className="col-span-2 sm:col-span-1 rounded-xl bg-rose-50/70 border border-rose-200/80 px-3 py-2">
                  <div className="text-[10px] font-semibold text-rose-500">ຍອດເງິນບິນ</div>
                  <div className="font-black text-rose-700 tabular-nums mt-0.5">
                    {formatLak(orderForVoid.final_total)}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 px-0.5">
                <span>
                  ພະນັກງານຂາຍ:{" "}
                  <strong className="text-slate-700">
                    {orderForVoid.cashier_name || "ພະນັກງານ"}
                  </strong>
                </span>
                <span>{formatReceiptDateTime(orderForVoid.offline_created_at)}</span>
              </div>
            </div>

            {/* Quick-Select Touch Void Reasons */}
            <div className="space-y-1.5">
              <label className="text-xs font-extrabold text-slate-700 block">
                ເລືອກສາເຫດການຍົກເລີກ
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {VOID_ORDER_REASONS.map((r) => {
                  const isSelected = selectedReason === r.label_lo;
                  return (
                    <button
                      key={r.code}
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => {
                        triggerHapticFeedback(15);
                        setSelectedReason(r.label_lo);
                      }}
                      className={`min-h-[40px] px-3 py-2 rounded-xl border text-left transition-all flex items-center justify-between gap-2 cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
                        isSelected
                          ? "border-rose-500 bg-rose-50 text-rose-800 shadow-2xs"
                          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                      } ${r.code === "OTHER" ? "sm:col-span-2" : ""}`}
                    >
                      <span className="text-xs font-bold leading-snug">{r.label_lo}</span>
                      {isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-rose-600" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Optional Note */}
            <div className="space-y-1">
              <label
                htmlFor="void-notes-input"
                className="text-xs font-bold text-slate-700 block"
              >
                ໝາຍເຫດເພີ່ມເຕີມ (ທາງເລືອກ)
              </label>
              <input
                id="void-notes-input"
                ref={notesInputRef}
                type="text"
                disabled={isSubmitting}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="ລະບຸລາຍລະອຽດເພີ່ມເຕີມຖ້າມີ..."
                className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs font-medium text-slate-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
              />
            </div>
          </div>

          {/* RIGHT COLUMN: Always-Visible Touch PIN Pad (No input field) */}
          <div className="md:col-span-5 flex flex-col">
            <div className="flex-1 rounded-2xl border border-slate-200 bg-slate-50/90 p-3.5 sm:p-4 flex flex-col justify-between gap-3">
              {/* Header & Eye Toggle */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800">
                  <Lock className="h-3.5 w-3.5 text-rose-600" />
                  <span>ກົດລະຫັດ PIN 6 ຫຼັກ</span>
                </div>

                <button
                  type="button"
                  onClick={() => setShowDigits((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  {showDigits ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" />
                      <span>ເຊື່ອງເລກ</span>
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" />
                      <span>ເບິ່ງເລກ</span>
                    </>
                  )}
                </button>
              </div>

              {/* 6-Slot Visual PIN Display */}
              <div className="grid grid-cols-6 gap-2 py-1">
                {[0, 1, 2, 3, 4, 5].map((idx) => {
                  const char = pin[idx];
                  const isFilled = Boolean(char);
                  const isCurrent = idx === pin.length;
                  return (
                    <div
                      key={idx}
                      className={`h-11 rounded-xl border flex items-center justify-center font-mono text-lg font-extrabold transition-all ${
                        isFilled
                          ? "border-rose-500 bg-white text-rose-700 shadow-2xs"
                          : isCurrent
                          ? "border-rose-400 bg-white ring-2 ring-rose-500/20"
                          : "border-slate-200 bg-white/70 text-slate-300"
                      }`}
                    >
                      {isFilled ? (
                        showDigits ? (
                          <span>{char}</span>
                        ) : (
                          <span className="h-2.5 w-2.5 rounded-full bg-rose-600" />
                        )
                      ) : (
                        <span className="h-1.5 w-1.5 rounded-full bg-slate-200" />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Error Feedback */}
              {activeError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl bg-rose-100/80 border border-rose-200 px-3 py-2 text-[11px] text-rose-800 font-bold"
                >
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-600 mt-0.5" />
                  <span className="leading-snug">{activeError}</span>
                </div>
              ) : (
                <p
                  className={`text-[11px] text-center font-semibold ${
                    pin.length === 6 ? "text-emerald-700" : "text-slate-500"
                  }`}
                >
                  {isSubmitting
                    ? "ກຳລັງກວດສອບ PIN ແລະ ຍົກເລີກບິນ..."
                    : pin.length === 6
                    ? "ປ້ອນ PIN ຄົບ 6 ຫຼັກແລ້ວ — ກົດປຸ່ມ 'ຢືນຢັນຍົກເລີກບິນ'"
                    : "ກົດລະຫັດ PIN ແລ້ວກົດປຸ່ມ 'ຢືນຢັນຍົກເລີກບິນ'"}
                </p>
              )}

              {/* 3x4 Ergonomic Touch Numpad */}
              <div className="grid grid-cols-3 gap-2">
                {NUMPAD_DIGITS.map((digit) => (
                  <button
                    key={digit}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => appendDigit(digit)}
                    className="min-h-[50px] h-12 rounded-xl bg-white border border-slate-200 hover:border-rose-300 hover:bg-rose-50/60 active:bg-rose-100 active:scale-95 text-lg font-extrabold font-mono text-slate-900 shadow-2xs transition-all flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50"
                  >
                    {digit}
                  </button>
                ))}

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleClear}
                  className="min-h-[50px] h-12 rounded-xl bg-amber-50 border border-amber-200 hover:bg-amber-100 active:scale-95 text-xs font-extrabold text-amber-800 transition-all flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-50"
                >
                  ລ້າງ
                </button>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => appendDigit("0")}
                  className="min-h-[50px] h-12 rounded-xl bg-white border border-slate-200 hover:border-rose-300 hover:bg-rose-50/60 active:bg-rose-100 active:scale-95 text-lg font-extrabold font-mono text-slate-900 shadow-2xs transition-all flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50"
                >
                  0
                </button>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleBackspace}
                  aria-label="ລຶບຕົວເລກ"
                  className="min-h-[50px] h-12 rounded-xl bg-slate-100 border border-slate-200 hover:bg-rose-100 hover:text-rose-700 hover:border-rose-200 active:scale-95 text-slate-700 transition-all flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 disabled:opacity-50"
                >
                  <Delete className="h-5 w-5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 3. Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200/80 bg-slate-50/70 px-5 py-3 shrink-0">
          <span className="text-[11px] font-semibold text-slate-500">
            ອະນຸຍາດທຸກ Role ໃນການຢືນຢັນຍົກເລີກບິນ
          </span>

          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={closeVoidDialog}
              disabled={isSubmitting}
              className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer active:scale-95 disabled:opacity-50"
            >
              ປິດ (Cancel)
            </button>

            <button
              type="button"
              onClick={() => submitVoid(pin)}
              disabled={isSubmitting || pin.length < 4}
              className="min-h-[44px] flex items-center gap-1.5 rounded-xl bg-rose-600 px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-rose-700 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>ກຳລັງຍົກເລີກ...</span>
                </>
              ) : (
                <>
                  <Ban className="h-4 w-4" />
                  <span>ຢືນຢັນຍົກເລີກບິນ</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
