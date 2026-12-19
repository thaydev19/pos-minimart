export const POS_SHORTCUTS = {
  SCAN: "F1",
  HOLD: "F2",
  CLEAR: "F4",
  CHECKOUT: "F8",
} as const;

export const DEFAULT_STORE = {
  id: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
  name_lo: "QuickOne",
  name_en: "QuickOne",
  branch: "ປາກຊອງ, ຈຳປາສັກ",
  phone: "020 58957775",
  taxCode: "",
  bankAccountNumber: "0401252597670",
  bankAccountName: "SOUTTHIXAY SIHABOUT MR",
  currency: "LAK",
};

export const DEFAULT_CASHIER = {
  id: "b0eebc99-9c0b-4ef8-bb6d-6bb9bd380b22",
  name: "ພະນັກງານຂາຍ (Cashier)",
  role: "cashier" as const,
  shiftNumber: "",
};

/** Cache-busted LAO QR image URL driven by the build-time SHA-256 hash of public/QR.png. */
export const PAYMENT_QR_IMAGE_URL = `/QR.png?v=${process.env.NEXT_PUBLIC_QR_HASH || "1"}`;
