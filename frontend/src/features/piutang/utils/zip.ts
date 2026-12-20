/** Penulis ZIP sederhana (metode store, tanpa kompresi) untuk arsip PDF laporan. */

const TABEL_CRC = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i += 1) {
    crc = TABEL_CRC[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function tanggalDos(d: Date): { time: number; date: number } {
  const year = Math.max(1980, d.getFullYear());
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

export interface BerkasZip {
  nama: string;
  data: Uint8Array;
}

export function buatZip(berkas: BerkasZip[]): Blob {
  const encoder = new TextEncoder();
  const now = tanggalDos(new Date());
  const lokal: Uint8Array[] = [];
  const pusat: Uint8Array[] = [];
  let offset = 0;

  for (const file of berkas) {
    const nama = encoder.encode(file.nama.replace(/\\/g, "/").replace(/^\/+/, ""));
    const crc = crc32(file.data);
    const ukuran = file.data.length;

    const header = new Uint8Array(30 + nama.length);
    const hv = new DataView(header.buffer);
    hv.setUint32(0, 0x04034b50, true);
    hv.setUint16(4, 20, true);
    hv.setUint16(6, 0x0800, true);
    hv.setUint16(8, 0, true);
    hv.setUint16(10, now.time, true);
    hv.setUint16(12, now.date, true);
    hv.setUint32(14, crc, true);
    hv.setUint32(18, ukuran, true);
    hv.setUint32(22, ukuran, true);
    hv.setUint16(26, nama.length, true);
    hv.setUint16(28, 0, true);
    header.set(nama, 30);

    lokal.push(header, file.data);

    const central = new Uint8Array(46 + nama.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, now.time, true);
    cv.setUint16(14, now.date, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, ukuran, true);
    cv.setUint32(24, ukuran, true);
    cv.setUint16(28, nama.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nama, 46);
    pusat.push(central);

    offset += header.length + file.data.length;
  }

  const ukuranPusat = pusat.reduce((a, b) => a + b.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, berkas.length, true);
  ev.setUint16(10, berkas.length, true);
  ev.setUint32(12, ukuranPusat, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const parts: BlobPart[] = [...lokal, ...pusat, end].map(
    (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer,
  );
  return new Blob(parts, { type: "application/zip" });
}
