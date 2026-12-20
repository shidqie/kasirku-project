import { create } from "zustand";
import { playSound, type SoundKind } from "@/lib/sound";
import {
  readSoundPreferences, SOUND_BEEP_KEY, SOUND_PREFS_KEY, type SoundPreferences,
} from "@/lib/soundPreferences";

interface SoundState {
  preferences: SoundPreferences;
  savePreferences: (preferences: SoundPreferences) => void;
}

export const useSoundStore = create<SoundState>((set) => ({
  preferences: readSoundPreferences(),
  savePreferences: (preferences) => {
    localStorage.setItem(SOUND_PREFS_KEY, JSON.stringify(preferences));
    localStorage.setItem(SOUND_BEEP_KEY, String(preferences.enabled));
    set({ preferences });
  },
}));

export function playPosSound(kind: SoundKind) {
  const prefs = useSoundStore.getState().preferences;
  if (prefs.enabled && prefs[kind]) playSound(kind, prefs.volume);
}
