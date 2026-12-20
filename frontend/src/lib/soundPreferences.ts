export const SOUND_BEEP_KEY = "kasirku_sound_beep";
export const SOUND_PREFS_KEY = "kasirku_sound_prefs";

export interface SoundPreferences {
  enabled: boolean;
  volume: number;
  scan: boolean;
  product: boolean;
  warning: boolean;
  payment: boolean;
  keypad: boolean;
}

export const DEFAULT_SOUND_PREFS: SoundPreferences = {
  enabled: true, volume: 70, scan: true, product: true, warning: true, payment: true, keypad: true,
};

export function readSoundPreferences(): SoundPreferences {
  try {
    const raw = localStorage.getItem(SOUND_PREFS_KEY);
    const saved: Partial<SoundPreferences> = raw ? JSON.parse(raw) : {};
    const legacy = localStorage.getItem(SOUND_BEEP_KEY);
    const prefs = { ...DEFAULT_SOUND_PREFS, ...saved };
    for (const key of ["enabled", "scan", "product", "warning", "payment", "keypad"] as const) {
      if (typeof prefs[key] !== "boolean") prefs[key] = DEFAULT_SOUND_PREFS[key];
    }
    if (!raw && legacy !== null) prefs.enabled = legacy === "true";
    prefs.volume = Number.isFinite(prefs.volume)
      ? Math.min(100, Math.max(0, Math.round(prefs.volume))) : DEFAULT_SOUND_PREFS.volume;
    return prefs;
  } catch {
    return { ...DEFAULT_SOUND_PREFS };
  }
}
