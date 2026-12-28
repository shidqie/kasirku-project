let ctx: AudioContext | null = null;
let bus: { dry: GainNode; echo: GainNode } | null = null;

export type SoundKind = "scan" | "product" | "warning" | "payment" | "keypad";

/** [frekuensi Hz, waktu mulai (detik), lama bunyi (detik)] */
type Note = [frequency: number, offset: number, length: number];

type Preset = {
  notes: Note[];
  wave: OscillatorType;
  /** Nada dasar + harmonik: [kelipatan frekuensi, kekuatan]. Harmonik membuat bunyi seperti lonceng, bukan bip. */
  partials: [ratio: number, gain: number][];
  /** Waktu naik (detik). Makin besar makin lembut. */
  attack: number;
  /** Pengali kenyaringan relatif. */
  level: number;
  /** Tambah gema halus di belakang nada. */
  echo: boolean;
};

// Semua nada diambil dari tangga nada C mayor, jadi urutan bunyinya terdengar harmonis.
const C6 = 1046.5;
const E6 = 1318.5;
const G6 = 1568;
const A4 = 440;
const F4 = 349.2;

const PRESETS: Record<SoundKind, Preset> = {
  // Satu "ting" kecil saat produk masuk.
  product: {
    notes: [[E6, 0, 0.22]],
    wave: "sine",
    partials: [[1, 1], [2, 0.25], [2.76, 0.07]],
    attack: 0.004,
    level: 1,
    echo: false,
  },
  // Bip scanner tajam dan keras agar terdengar jelas di lingkungan kasir yang ramai.
  scan: {
    notes: [[2100, 0, 0.11], [2600, 0.06, 0.16]],
    wave: "square",
    partials: [[1, 1], [1.5, 0.25]],
    attack: 0.002,
    level: 1.0,
    echo: false,
  },
  // Dua nada turun yang rendah dan membulat, tegas tapi tidak menusuk.
  warning: {
    notes: [[A4, 0, 0.22], [F4, 0.16, 0.38]],
    wave: "triangle",
    partials: [[1, 1], [2, 0.15]],
    attack: 0.012,
    level: 1.1,
    echo: false,
  },
  // Arpeggio C-E-G dengan gema: terasa seperti "berhasil".
  payment: {
    notes: [[C6, 0, 0.3], [E6, 0.09, 0.3], [G6, 0.18, 0.6]],
    wave: "sine",
    partials: [[1, 1], [2, 0.2], [3, 0.08]],
    attack: 0.006,
    level: 0.9,
    echo: true,
  },
  // Ketukan pendek seperti klik kayu.
  keypad: {
    notes: [[1000, 0, 0.05]],
    wave: "sine",
    partials: [[1, 1]],
    attack: 0.002,
    level: 0.6,
    echo: false,
  },
};

const FLOOR = 0.0001;

/** Rantai audio dibuat sekali: lowpass (menghaluskan) + compressor + gema tipis. */
function getBus(c: AudioContext) {
  if (bus) return bus;

  const compressor = c.createDynamicsCompressor();
  compressor.connect(c.destination);

  const tone = c.createBiquadFilter();
  tone.type = "lowpass";
  tone.frequency.value = 6500;
  tone.Q.value = 0.4;
  tone.connect(compressor);

  const dry = c.createGain();
  dry.connect(tone);

  const echo = c.createGain();
  const delay = c.createDelay(0.5);
  delay.delayTime.value = 0.15;
  const feedbackTone = c.createBiquadFilter();
  feedbackTone.type = "lowpass";
  feedbackTone.frequency.value = 3500;
  const feedback = c.createGain();
  feedback.gain.value = 0.3;
  const wet = c.createGain();
  wet.gain.value = 0.3;

  echo.connect(delay);
  delay.connect(feedbackTone);
  feedbackTone.connect(feedback);
  feedback.connect(delay);
  delay.connect(wet);
  wet.connect(tone);

  bus = { dry, echo };
  return bus;
}

export function playSound(kind: SoundKind, volume = 70): void {
  if (typeof window === "undefined" || !Number.isFinite(volume) || volume <= 0) return;
  try {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    ctx ??= new Ctor();
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});

    const c = ctx;
    const out = getBus(c);
    const preset = PRESETS[kind];
    const t = c.currentTime;

    // Kurva kuadrat: volume rendah tetap terasa pelan, bukan tiba-tiba hilang.
    // Khusus "scan" dipakai gain jauh lebih tinggi agar bip terdengar keras dan tegas.
    const user = Math.min(100, volume) / 100;
    const total = preset.partials.reduce((sum, [, g]) => sum + g, 0);
    const maxGain = kind === "scan" ? 0.85 : 0.22;
    const level =
      kind === "scan"
        ? (Math.max(0.55, user) * maxGain * preset.level) / total
        : (user * user * maxGain * preset.level) / total;

    if (kind === "scan" && typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate([70, 30, 70]);
    }

    for (const [frequency, offset, length] of preset.notes) {
      const start = t + offset;
      const end = start + length;

      for (const [ratio, partialGain] of preset.partials) {
        const osc = c.createOscillator();
        const gain = c.createGain();
        const peak = Math.max(level * partialGain, FLOOR * 2);
        // Harmonik atas hilang lebih cepat, seperti lonceng sungguhan.
        const partialEnd = ratio > 1 ? start + length * 0.6 : end;

        osc.type = preset.wave;
        osc.frequency.value = frequency * ratio;

        gain.gain.setValueAtTime(FLOOR, start);
        gain.gain.linearRampToValueAtTime(peak, start + preset.attack);
        gain.gain.exponentialRampToValueAtTime(FLOOR, partialEnd);

        osc.connect(gain);
        gain.connect(out.dry);
        if (preset.echo) gain.connect(out.echo);

        osc.onended = () => {
          osc.disconnect();
          gain.disconnect();
        };
        osc.start(start);
        osc.stop(partialEnd + 0.02);
      }
    }
  } catch {
    // Audio tidak boleh menghambat transaksi.
  }
}

export const playBeep = (enabled = true) => { if (enabled) playSound("product"); };
export const playScan = (enabled = true) => { if (enabled) playSound("scan"); };
export const playError = (enabled = true) => { if (enabled) playSound("warning"); };