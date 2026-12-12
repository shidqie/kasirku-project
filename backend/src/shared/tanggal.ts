const WIB = 7 * 3600e3;

export function kodeTanggal(d = new Date()) {
  return new Date(d.getTime() + WIB).toISOString().slice(0, 10).replace(/-/g, "");
}

export function rentangHariIni() {
  const y = new Date(Date.now() + WIB).toISOString().slice(0, 10);
  return { start: new Date(`${y}T00:00:00+07:00`), end: new Date(`${y}T23:59:59.999+07:00`) };
}

export const awalHari = (s: string) => new Date(`${s}T00:00:00+07:00`);
export const akhirHari = (s: string) => new Date(`${s}T23:59:59.999+07:00`);
