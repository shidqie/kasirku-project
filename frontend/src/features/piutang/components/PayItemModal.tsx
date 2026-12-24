import { useEffect, useRef, useState } from "react";
import { formatRupiah } from "@/lib/format";
import { Alert, Badge, Button, Checkbox, ListRow, RupiahInput, Tabs } from "@/components/ui";
import { SliderDrawer } from "@/components/ui/SliderDrawer";
import type { PiutangKasbon } from "../types";
import type { Proof } from "@/components/quick-qris/QuickQRIS";
// Container mengambil config QRIS (gambar + nama merchant) dari /qris/config sendiri
import { QuickQRISContainer } from "@/components/quick-qris/QuickQRISContainer";

export type Metode = "TUNAI" | "QRIS";

const METODE: { key: Metode; label: string }[] = [
  { key: "TUNAI", label: "Tunai" },
  { key: "QRIS", label: "QRIS" },
];

type Mode = "pilih" | "kecualikan" | "nominal";

type Loose = Record<string, unknown>;

/** Mode lunasi semua: tidak memilih item, langsung sebesar total sisa. */
type Semua = { nama: string; total: number };

export type PaySelection =
  | { mode: "ITEM"; itemIds: string[] }
  | { mode: "NOMINAL"; jumlah: number };

type Props = {
  open: boolean;
  onClose: () => void;
  kasbon: PiutangKasbon | null;
  semua?: Semua | null;
  loading?: boolean;
  /** Pada mode lunasi semua, selection berisi ITEM dengan itemIds kosong. */
  onConfirm: (selection: PaySelection, metode: Metode, bukti?: Proof) => void | Promise<void>;
};

const asList = (v: unknown): Loose[] => (Array.isArray(v) ? (v as Loose[]) : []);

/** Cari nama barang di item, termasuk di objek relasinya (produk, menu, dll). */
function namaBarang(it: Loose): string {
  const relasi = [it.produk, it.barang, it.menu, it.product].filter(
    (v): v is Loose => Boolean(v) && typeof v === "object",
  );
  for (const o of [it, ...relasi]) {
    // Prioritaskan field "nama..." / "name", abaikan nama orang (pengambil, kasir, dll)
    const key = Object.keys(o).find(
      (k) =>
        /^(nama|name|nama_?(produk|barang|item|menu)|product_?name)$/i.test(k) &&
        typeof o[k] === "string" &&
        o[k] !== "",
    );
    if (key) return String(o[key]);
  }
  const teks = [it.produk, it.barang, it.menu, it.deskripsi, it.keterangan].find(
    (v) => typeof v === "string" && v !== "",
  );
  return teks ? String(teks) : "Tanpa nama";
}

const WIB_DATE_OPTS: Intl.DateTimeFormatOptions = {
  weekday: "long",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Jakarta",
};

function dateGroupInfo(rawDate: unknown): { key: string; label: string } {
  if (typeof rawDate !== "string" || !rawDate) return { key: "", label: "" };
  const d = new Date(rawDate);
  if (Number.isNaN(d.getTime())) return { key: "", label: "" };
  const key = d.toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  const label = d.toLocaleDateString("id-ID", WIB_DATE_OPTS);
  return { key, label };
}

/** Item bisa langsung di kasbon.items atau dikelompokkan di kasbon.pengambilan[].items. */
function itemsOf(kasbon: PiutangKasbon | null) {
  if (!kasbon) return [];
  const x = kasbon as unknown as Loose;
  const grup = asList(x.pengambilan ?? x.pengambilanBon);
  const raw: Array<{ it: Loose; tanggalRaw: unknown }> = grup.length
    ? grup.flatMap((g) => {
        const tg = g.tanggal ?? g.createdAt ?? x.createdAt ?? x.tanggal;
        return asList(g.items ?? g.details).map((it) => ({
          it,
          tanggalRaw: it.tanggalPengambilan ?? it.createdAt ?? tg,
        }));
      })
    : asList(x.items ?? x.details ?? x.detail).map((it) => ({
        it,
        tanggalRaw: it.tanggalPengambilan ?? it.createdAt ?? x.createdAt ?? x.tanggal,
      }));

  return raw
    // Item yang sudah lunas tidak ditampilkan
    .filter(({ it }) => !(it.lunas || it.isPaid || it.sudahDibayar || it.status === "LUNAS"))
    .map(({ it, tanggalRaw }) => {
      const produk = (it.produk ?? it.barang ?? {}) as Loose;
      const qty = Number(it.qty ?? it.jumlah ?? 1);
      const harga = Number(it.harga ?? it.hargaSatuan ?? produk.harga ?? 0);
      const { key: tanggalKey, label: tanggalLabel } = dateGroupInfo(tanggalRaw);
      return {
        id: String(it.id),
        nama: namaBarang(it),
        qty,
        harga,
        satuan: String(it.satuan ?? produk.satuan ?? "pcs"),
        subtotal: Number(it.subtotal ?? it.subTotal ?? qty * harga),
        tanggalKey,
        tanggalLabel,
      };
    });
}

export function PayItemModal({
  open,
  onClose,
  kasbon,
  semua = null,
  loading = false,
  onConfirm,
}: Props) {
  const [metode, setMetode] = useState<Metode>("TUNAI");
  const [showQris, setShowQris] = useState(false);
  const [pesan, setPesan] = useState("");
  // Simpan data terakhir supaya isi drawer tidak hilang saat animasi tutup
  const [shown, setShown] = useState<PiutangKasbon | null>(kasbon);
  const [shownSemua, setShownSemua] = useState<Semua | null>(semua);
  // Item yang dicentang. Artinya tergantung mode: dibayar (Pilih) atau dikecualikan (Kecualikan).
  const [selected, setSelected] = useState<string[]>([]);
  const [mode, setMode] = useState<Mode>("pilih");
  const [nominal, setNominal] = useState(0);

  const namaSemua = semua?.nama;
  const totalSemua = semua?.total;
  const kasbonId = kasbon?.id ?? null;
  const kasbonRef = useRef(kasbon);
  kasbonRef.current = kasbon;

  useEffect(() => {
    const currentKasbon = kasbonRef.current;
    const dataSemua =
      namaSemua !== undefined && totalSemua !== undefined
        ? { nama: namaSemua, total: totalSemua }
        : null;
    if (!currentKasbon && !dataSemua) return;
    setShown(currentKasbon);
    setShownSemua(dataSemua);
    setSelected([]);
    setMode("pilih");
    setNominal(0);
    setMetode("TUNAI");
    setShowQris(false);
    setPesan("");
  }, [open, kasbonId, namaSemua, totalSemua]);

  if (!shown && !shownSemua) return null;

  const kecualikan = mode === "kecualikan";
  const items = itemsOf(shown);

  // Item yang benar-benar akan dibayar
  const dibayarIds = kecualikan
    ? items.filter((it) => !selected.includes(it.id)).map((it) => it.id)
    : selected;

  const nominalMode = mode === "nominal" && !shownSemua;
  const sisaTagihan = shownSemua
    ? shownSemua.total
    : Math.max(0, Number(shown?.sisa ?? 0));
  const total = shownSemua
    ? shownSemua.total
    : items.filter((it) => dibayarIds.includes(it.id)).reduce((a, it) => a + it.subtotal, 0);
  const jumlahDitampilkan = nominalMode ? nominal : total;
  const nominalValid = nominal > 0 && nominal <= sisaTagihan;
  const judul = shownSemua ? "Bayar Semua" : "Bayar Item";
  const kode = shownSemua
    ? shownSemua.nama
    : String((shown as unknown as Loose).kodeBon ?? shown?.id);
  const bisaBayar = nominalMode
    ? nominalValid
    : shownSemua
      ? total > 0
      : dibayarIds.length > 0;

  const semuaTerpilih = items.length > 0 && items.every((it) => selected.includes(it.id));
  const sebagianTerpilih = selected.length > 0 && !semuaTerpilih;

  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const toggleSemua = () => setSelected(semuaTerpilih ? [] : items.map((it) => it.id));

  // Ganti mode: centangan direset supaya artinya tidak tertukar
  const gantiMode = (next: string) => {
    if (next === mode) return;
    setMode(next as Mode);
    setSelected([]);
    setPesan("");
  };

  const tutup = () => {
    if (!loading) onClose();
  };

  const pilihanBayar = (): PaySelection =>
    nominalMode
      ? { mode: "NOMINAL", jumlah: nominal }
      : { mode: "ITEM", itemIds: dibayarIds };

  const bayar = () => {
    setPesan("");
    if (nominalMode && !nominalValid) {
      setPesan(
        nominal > sisaTagihan
          ? `Nominal melebihi sisa tagihan (${formatRupiah(sisaTagihan)}).`
          : "Masukkan nominal pembayaran.",
      );
      return;
    }
    if (metode === "QRIS") setShowQris(true);
    else void onConfirm(pilihanBayar(), "TUNAI");
  };

  const selesaiQris = async (nominalQris: number, bukti: Proof) => {
    setShowQris(false);
    // Nominal di QuickQRIS bisa diubah, jadi harus dicocokkan lagi
    if (nominalQris !== jumlahDitampilkan) {
      URL.revokeObjectURL(bukti.url);
      setPesan(
        `Nominal QRIS harus ${formatRupiah(jumlahDitampilkan)}. Pembayaran belum disimpan.`,
      );
      return;
    }
    await onConfirm(pilihanBayar(), "QRIS", bukti);
    URL.revokeObjectURL(bukti.url);
  };

  // Drawer item disembunyikan selagi QRIS tampil, supaya dua drawer tidak bertumpuk
  if (showQris) {
    return (
      <QuickQRISContainer
        open={open}
        onClose={() => setShowQris(false)}
        onDone={(nominal, bukti) => void selesaiQris(nominal, bukti)}
        initialNominal={jumlahDitampilkan}
        langsungTampil
      />
    );
  }

  /* Daftar item. Dipakai di kedua tab; Tabs hanya menampilkan tab yang aktif. */
  const daftarItem = (
    <div>
      {kecualikan ? (
        <div className="flex items-center justify-between gap-3 pb-2 text-xs text-app-muted">
          <span>Centang item yang tidak ikut dibayar.</span>
          <Badge tone={selected.length > 0 ? "warning" : "neutral"}>
            {selected.length} dikecualikan
          </Badge>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 border-b border-app-border pb-3">
          <Checkbox
            label="Pilih semua"
            checked={semuaTerpilih}
            ref={(el) => {
              if (el) el.indeterminate = sebagianTerpilih;
            }}
            onChange={toggleSemua}
            disabled={loading}
            className="items-center"
          />
          <Badge>
            {selected.length}/{items.length}
          </Badge>
        </div>
      )}

      {(() => {
        const groups: Array<{ key: string; label: string; items: typeof items }> = [];
        for (const it of items) {
          const last = groups[groups.length - 1];
          if (last && last.key === it.tanggalKey) {
            last.items.push(it);
          } else {
            groups.push({
              key: it.tanggalKey || `g-${groups.length}`,
              label: it.tanggalLabel,
              items: [it],
            });
          }
        }
        const showHeaders = groups.length > 1 || Boolean(groups[0]?.label);

        return (
          <div className="space-y-4">
            {groups.map((group) => (
              <div key={group.key} className="space-y-0">
                {showHeaders && group.label && (
                  <p className="pt-3 pb-1 text-xs font-medium text-app-muted">
                    {group.label}
                  </p>
                )}
                <ul>
                  {group.items.map((it) => {
                    const dicentang = selected.includes(it.id);
                    const dikecualikan = kecualikan && dicentang;
                    return (
                      <li key={it.id}>
                        <ListRow
                          className={dikecualikan ? "opacity-50" : undefined}
                          title={
                            <Checkbox
                              checked={dicentang}
                              onChange={() => toggle(it.id)}
                              disabled={loading}
                              className="items-center [&>span]:min-w-0 [&>span]:flex-1"
                              label={
                                <span
                                  className={`block capitalize [overflow-wrap:anywhere] ${
                                    dikecualikan ? "line-through" : ""
                                  }`}
                                >
                                  {it.nama}
                                </span>
                              }
                              description={`${it.qty} ${it.satuan} × ${formatRupiah(it.harga)}`}
                            />
                          }
                          trailing={
                            <span
                              className={`text-sm font-medium tabular-nums ${
                                dikecualikan ? "line-through" : ""
                              }`}
                            >
                              {formatRupiah(it.subtotal)}
                            </span>
                          }
                        />
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        );
      })()}
    </div>
  );

  const nominalPanel = (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <label
          htmlFor="nominal-pembayaran"
          className="block text-sm font-medium text-app-text"
        >
          Nominal pembayaran
        </label>
        <RupiahInput
          id="nominal-pembayaran"
          value={nominal}
          onValueChange={(value) => {
            setNominal(value);
            setPesan("");
          }}
          max={sisaTagihan}
          disabled={loading}
          invalid={nominal > sisaTagihan}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-app-muted">
        <span>
          Sisa tagihan{" "}
          <span className="font-semibold text-app-text">{formatRupiah(sisaTagihan)}</span>
        </span>
        {sisaTagihan > 0 && nominal !== sisaTagihan && (
          <button
            type="button"
            onClick={() => {
              setNominal(sisaTagihan);
              setPesan("");
            }}
            disabled={loading}
            className="font-medium text-app-primary hover:underline disabled:opacity-50"
          >
            Bayar penuh
          </button>
        )}
      </div>
      {nominal > sisaTagihan && (
        <Alert tone="danger">Nominal melebihi sisa tagihan.</Alert>
      )}
    </div>
  );

  const pesanItemKosong = (
    <p className="py-10 text-center text-sm text-app-muted">
      Tidak ada item yang perlu dibayar.
    </p>
  );

  return (
    <SliderDrawer
      open={open}
      onClose={tutup}
      closeOnOverlay={!loading}
      showClose={!loading}
      title={judul}
      description={kode}
      size="md"
      footer={
        <div className="space-y-3">
          <ListRow
            className="border-b-0 py-0"
            title={nominalMode ? "Nominal dibayar" : shownSemua ? "Total tagihan" : "Total dibayar"}
            description={
              !nominalMode && !shownSemua && dibayarIds.length > 0
                ? `${dibayarIds.length} item`
                : undefined
            }
            trailing={
              <span className="text-xl font-semibold tabular-nums">
                {formatRupiah(jumlahDitampilkan)}
              </span>
            }
          />

          <div role="radiogroup" aria-label="Metode pembayaran" className="grid grid-cols-2 gap-2">
            {METODE.map((m) => (
              <Button
                key={m.key}
                role="radio"
                aria-checked={metode === m.key}
                size="sm"
                variant={metode === m.key ? "primary" : "outline"}
                disabled={loading}
                onClick={() => setMetode(m.key)}
              >
                {m.label}
              </Button>
            ))}
          </div>

          {pesan && <Alert tone="danger">{pesan}</Alert>}

          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={tutup} disabled={loading}>
              Batal
            </Button>
            <Button
              variant="primary"
              disabled={!bisaBayar}
              loading={loading}
              onClick={bayar}
            >
              {metode === "QRIS" ? "Lanjut ke QRIS" : nominalMode ? "Bayar" : judul}
            </Button>
          </div>
        </div>
      }
    >
      {shownSemua ? (
        <p className="py-2 text-sm text-app-muted [overflow-wrap:anywhere]">
          Melunasi seluruh sisa kasbon{" "}
          <span className="font-semibold text-app-text">{shownSemua.nama}</span>.
        </p>
      ) : (
        <Tabs
          value={mode}
          onValueChange={gantiMode}
          panelClassName="pt-3"
          items={[
            {
              id: "pilih",
              label: "Pilih",
              content: items.length === 0 ? pesanItemKosong : daftarItem,
              disabled: loading,
            },
            {
              id: "kecualikan",
              label: "Kecualikan",
              content: items.length === 0 ? pesanItemKosong : daftarItem,
              disabled: loading,
            },
            {
              id: "nominal",
              label: "Nominal",
              content: nominalPanel,
              disabled: loading,
            },
          ]}
        />
      )}
    </SliderDrawer>
  );
}