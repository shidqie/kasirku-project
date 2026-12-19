/**
 * Suara POS. Ganti isi `src/lib/sound.ts` dengan file ini.
 *  - playBeep : ketuk produk (satu "tiiit" pendek)
 *  - playScan : scan barcode berhasil (dua nada naik, "ti-tiit")
 *  - playError: scan gagal / stok habis (nada rendah turun, "tut-tuut")
 * Semua berbunyi dengan volume penuh; parameter `enabled=false` membuatnya senyap.
 */

let ctx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx ??= new Ctor(); // satu AudioContext dipakai ulang
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

/** Satu nada kotak volume penuh, rata, lalu dipotong cepat agar tidak ada bunyi "klik". */
function tone(c: AudioContext, freq: number, start: number, length: number) {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = "square";
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(1, start);
  gain.gain.setValueAtTime(1, start + length - 0.01);
  gain.gain.linearRampToValueAtTime(0, start + length);
  osc.connect(gain).connect(c.destination);
  osc.start(start);
  osc.stop(start + length + 0.01);
}

/** Setiap nada: [frekuensi Hz, jeda mulai (detik), lama (detik)]. */
type Note = [freq: number, offset: number, length: number];

function play(enabled: boolean, notes: Note[]): void {
  if (!enabled) return;
  try {
    const c = getContext();
    if (!c) return;
    const t = c.currentTime;
    for (const [freq, offset, length] of notes) tone(c, freq, t + offset, length);
  } catch {
    // Abaikan jika browser memblokir audio otomatis
  }
}

export const playBeep = (enabled = true) => play(enabled, [[2800, 0, 0.12]]);

export const playScan = (enabled = true) =>
  play(enabled, [
    [2400, 0, 0.07],
    [3200, 0.09, 0.09],
  ]);

export const playError = (enabled = true) =>
  play(enabled, [
    [400, 0, 0.14],
    [300, 0.17, 0.2],
  ]);