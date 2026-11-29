// ============================================================================
// Role & Menu Permission Constants (Single Source of Truth)
// ============================================================================

export interface AppMenuDefinition {
  href: string;
  name_lo: string;
  subname_lo: string;
  description_lo: string;
}

export const APP_MENU_DEFINITIONS: AppMenuDefinition[] = [
  {
    href: "/pos",
    name_lo: "ຂາຍໜ້າຮ້ານ (POS)",
    subname_lo: "ຈຸດຂາຍດ່ວນ",
    description_lo: "ໜ້າຈໍຂາຍສິນຄ້າ, ສະແກນບາໂຄດ, ຮັບເງິນ ແລະ ພິມໃບບິນ",
  },
  {
    href: "/dashboard",
    name_lo: "ພາບລວມ (Dashboard)",
    subname_lo: "ສະຖິຕິ & ຍອດຂາຍ",
    description_lo: "ເບິ່ງຍອດຂາຍລວມ, ກຳໄລຂັ້ນຕົ້ນ ແລະ ສະຖິຕິຮ້ານ",
  },
  {
    href: "/products",
    name_lo: "ສິນຄ້າ & ຫົວໜ່ວຍ",
    subname_lo: "ລາຍການສິນຄ້າ & ລາຄາ",
    description_lo: "ເພີ່ມ, ແກ້ໄຂ, ລຶບສິນຄ້າ ແລະ ຕັ້ງຄ່າລາຄາຂາຍ/ຕົ້ນທຶນ",
  },
  {
    href: "/categories",
    name_lo: "ໝວດໝູ່ສິນຄ້າ",
    subname_lo: "ຈັດການໝວດ & ໄອຄອນ",
    description_lo: "ຈັດການໝວດໝູ່ສິນຄ້າ ແລະ ໄອຄອນສະແດງຜົນ",
  },
  {
    href: "/inventory",
    name_lo: "ສາງສິນຄ້າ & FEFO",
    subname_lo: "ຈັດການສະຕັອກ & ວັນໝົດອາຍຸ",
    description_lo: "ນຳເຂົ້າສະຕັອກ, ຕິດຕາມລັອດ ແລະ ປັບຍອດສາງ",
  },
  {
    href: "/orders",
    name_lo: "ປະຫວັດບິນ & ກະ",
    subname_lo: "ລາຍການບິນ & ປິດກະຂາຍ",
    description_lo: "ກວດສອບໃບບິນຂາຍ, ພິມບິນຄືນ ແລະ ເບິ່ງກະຂາຍເຄື່ອງ",
  },
  {
    href: "/staff",
    name_lo: "ຈັດການພະນັກງານ",
    subname_lo: "ບັນຊີ & ສິດການໃຊ້ງານ",
    description_lo: "ຈັດການບັນຊີພະນັກງານ, PIN ແລະ ກຳນົດສິດ Role",
  },
  {
    href: "/settings",
    name_lo: "ຕັ້ງຄ່າລະບົບ",
    subname_lo: "ເຄື່ອງພິມ, ພາສີ & LAO QR",
    description_lo: "ຕັ້ງຄ່າເຄື່ອງພິມ, ລິ້ນຊັກເງິນ, ຈໍລູກຄ້າ ແລະ ອັບເດດລະບົບ",
  },
];

export const ALL_MENU_HREFS = APP_MENU_DEFINITIONS.map((m) => m.href);

export interface RoleDefinition {
  id: string;
  baseRole: "owner" | "store_manager" | "cashier";
  name_lo: string;
  name_en: string;
  description_lo: string;
  badgeClass: string;
  allowedMenus: string[];
  isSystem?: boolean;
}

export const ROLE_BADGE_PALETTES: Array<{ id: string; label: string; badgeClass: string }> = [
  {
    id: "purple",
    label: "Purple (Admin)",
    badgeClass: "bg-purple-50 text-purple-700 border-purple-200",
  },
  {
    id: "blue",
    label: "Blue (Manager)",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
  },
  {
    id: "emerald",
    label: "Emerald (POS)",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  {
    id: "amber",
    label: "Amber (Stock)",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  {
    id: "rose",
    label: "Rose",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
  },
  {
    id: "slate",
    label: "Slate",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
  },
];

export const DEFAULT_ROLE_DEFINITIONS: RoleDefinition[] = [
  {
    id: "owner",
    baseRole: "owner",
    name_lo: "ເຈົ້າຂອງຮ້ານ / Admin",
    name_en: "Owner / Admin",
    description_lo: "ເຂົ້າໄດ້ທຸກເມນູ ແລະ ທຸກຟັງຊັນໃນລະບົບ",
    badgeClass: "bg-purple-50 text-purple-700 border-purple-200",
    allowedMenus: [...ALL_MENU_HREFS],
    isSystem: true,
  },
  {
    id: "store_manager",
    baseRole: "store_manager",
    name_lo: "ຜູ້ຈັດການຮ້ານ (Manager)",
    name_en: "Store Manager",
    description_lo: "ເຂົ້າໄດ້ທຸກເມນູໃນການຄຸ້ມຄອງຮ້ານ ແລະ ສະຕັອກ",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    allowedMenus: [...ALL_MENU_HREFS],
    isSystem: true,
  },
  {
    id: "cashier",
    baseRole: "cashier",
    name_lo: "ພະນັກງານຂາຍ (Cashier)",
    name_en: "POS Cashier",
    description_lo: "ເຂົ້າໄດ້ສະເພາະໜ້າຂາຍ POS ແລະ ປະຫວັດໃບບິນຂາຍ",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    allowedMenus: ["/pos", "/orders"],
    isSystem: true,
  },
];
