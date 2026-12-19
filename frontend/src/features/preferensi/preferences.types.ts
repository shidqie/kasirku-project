export type DisplayDensity = "compact" | "comfortable";

export interface PosPreferences {
  showProductImage: boolean;
  showProductBrand: boolean;
  showProductStock: boolean;
  showOutOfStockProducts: boolean;
  displayDensity: DisplayDensity;
}

export const POS_PREFS_KEY = "kasirku_pos_prefs";
export const POS_PREFS_EVENT = "kasirku:pos-prefs-updated";

export const DEFAULT_POS_PREFS: PosPreferences = {
  showProductImage: true,
  showProductBrand: true,
  showProductStock: true,
  showOutOfStockProducts: false,
  displayDensity: "compact",
};

export function readPosPreferences(): PosPreferences {
  try {
    const raw = localStorage.getItem(POS_PREFS_KEY);
    if (!raw) return DEFAULT_POS_PREFS;
    return { ...DEFAULT_POS_PREFS, ...(JSON.parse(raw) as Partial<PosPreferences>) };
  } catch {
    return DEFAULT_POS_PREFS;
  }
}

export function savePosPreferences(prefs: PosPreferences): void {
  try {
    localStorage.setItem(POS_PREFS_KEY, JSON.stringify(prefs));
    window.dispatchEvent(new CustomEvent(POS_PREFS_EVENT, { detail: prefs }));
  } catch {
    // abaikan error storage
  }
}
