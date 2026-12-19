import { useSyncExternalStore } from "react";

/**
 * Store profil toko (disimpan di localStorage).
 * Dipakai halaman Profil Toko (tulis) dan PDF/struk/dll (baca).
 * Letakkan di: src/lib/profilToko.ts
 */

const STORAGE_KEY = "profil-toko";

export interface ProfilToko {
  namaToko: string;
  pemilik: string;
  jenisUsaha: string;
  deskripsi: string;
  telepon: string;
  email: string;
  alamat: string;
  kelurahan: string;
  kecamatan: string;
  kota: string;
  provinsi: string;
  kodePos: string;
  jamBuka: string;
  jamTutup: string;
  hariLibur: string;
  hariOperasional: string[];
  /** Data URL (base64) agar tetap ada setelah reload & bisa dipakai di PDF. */
  logo: string | null;
}

export const PROFIL_DEFAULT: ProfilToko = {
  namaToko: "Kasirku",
  pemilik: "",
  jenisUsaha: "Toko Kelontong",
  deskripsi: "",
  telepon: "",
  email: "",
  alamat: "",
  kelurahan: "",
  kecamatan: "",
  kota: "",
  provinsi: "",
  kodePos: "",
  jamBuka: "08:00",
  jamTutup: "21:00",
  hariLibur: "",
  hariOperasional: ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"],
  logo: null,
};

let cache: ProfilToko | null = null;
const listeners = new Set<() => void>();

function baca(): ProfilToko {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? { ...PROFIL_DEFAULT, ...JSON.parse(raw) } : PROFIL_DEFAULT;
  } catch {
    return PROFIL_DEFAULT;
  }
}

function notify() {
  listeners.forEach((l) => l());
}

export function getProfilToko(): ProfilToko {
  if (!cache) cache = baca();
  return cache;
}

/** Mengembalikan false bila penyimpanan gagal (mis. kuota penuh). */
export function simpanProfilToko(next: ProfilToko): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    return false;
  }
  cache = next;
  notify();
  return true;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  // Sinkron antar tab.
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      cache = null;
      cb();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useProfilToko(): ProfilToko {
  return useSyncExternalStore(subscribe, getProfilToko, () => PROFIL_DEFAULT);
}

/** Alamat satu baris dari field alamat yang terisi. */
export function alamatToko(p: ProfilToko): string {
  return [p.alamat, p.kelurahan, p.kecamatan, p.kota, p.provinsi, p.kodePos]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(", ");
}