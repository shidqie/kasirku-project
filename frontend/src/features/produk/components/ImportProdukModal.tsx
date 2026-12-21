import { useEffect, useRef, useState, type ReactNode } from "react";
import { ClipboardPaste, Copy, Trash2 } from "lucide-react";
import {
  AddButton,
  CancelButton,
  DownloadButton,
  ImportButton,
} from "@/components/ui/AppButtons";
import { Button } from "@/components/ui/Button";
import { IconButton, Input, Modal, RupiahInput, Select, Tabs } from "@/components/ui";
import {
  bacaProdukCsv,
  bacaProdukXlsx,
  kelompokkanImport,
  parseAngka,
  unduhTemplateXlsx,
  validasiTabel,
  type ErrorImport,
  type KelompokImport,
} from "@/features/produk/lib/produk-csv";

export type HasilImport = {
  berhasil: number;
  gagal: { label: string; pesan: string }[];
};

type Props = {
  open: boolean;
  onClose: () => void;
  kategoriValid: string[];
  /** Barcode produk yang sudah ada, supaya bentrok terdeteksi sebelum dikirim. */
  barcodeTerpakai?: Set<string>;
  onImport: (kelompok: KelompokImport) => Promise<HasilImport>;
};

/* ---------------------------------------------------------------------------
 * Baris form
 * ------------------------------------------------------------------------- */

type BarisForm = {
  id: string;
  nama: string;
  kategori: string;
  satuan: string;
  barcode: string;
  stok: string;
  stokMin: string;
  hargaBeli: number;
  hargaJual: number;
  merek: string;
  induk: string;
  atribut: string;
};

const HEADER_TABEL = [
  "nama",
  "kategori",
  "merek",
  "satuan",
  "barcode",
  "stok",
  "stok_min",
  "harga_beli",
  "harga_jual",
  "induk",
  "atribut_varian",
];

const SATUAN_UMUM = ["pcs", "botol", "pack", "dus", "karung", "kg", "liter", "renteng", "sachet", "pouch"];

const MAKS_UKURAN = 2 * 1024 * 1024;

const kosong = (r: BarisForm) =>
  !r.nama.trim() &&
  !r.induk.trim() &&
  !r.atribut.trim() &&
  !r.barcode.trim() &&
  !r.stok &&
  r.hargaBeli === 0 &&
  r.hargaJual === 0;

const labelLabel = "mb-1 block text-xs font-medium text-app-muted";

function Kolom({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={className}>
      <span className={labelLabel}>{label}</span>
      {children}
    </label>
  );
}

export function ImportProdukModal({
  open,
  onClose,
  kategoriValid,
  barcodeTerpakai,
  onImport,
}: Props) {
  const idRef = useRef(0);
  const nextId = () => `b${++idRef.current}`;

  const barisBaru = (dari?: Partial<BarisForm>): BarisForm => ({
    id: nextId(),
    nama: "",
    kategori: "",
    satuan: "pcs",
    barcode: "",
    stok: "",
    stokMin: "",
    hargaBeli: 0,
    hargaJual: 0,
    merek: "",
    induk: "",
    atribut: "",
    ...dari,
  });

  const [tab, setTab] = useState<"form" | "file">("form");
  const [rows, setRows] = useState<BarisForm[]>(() => [barisBaru()]);
  const [errForm, setErrForm] = useState<Record<string, string[]>>({});
  const [ringkasan, setRingkasan] = useState("");
  const [fokusBaru, setFokusBaru] = useState<string | null>(null);
  const [tempelBuka, setTempelBuka] = useState(false);
  const [tempelTeks, setTempelTeks] = useState("");

  // tab file
  const inputRef = useRef<HTMLInputElement>(null);
  const [namaFile, setNamaFile] = useState("");
  const [kelompokFile, setKelompokFile] = useState<KelompokImport | null>(null);
  const [errFile, setErrFile] = useState<ErrorImport[]>([]);

  const [busy, setBusy] = useState(false);
  const [hasil, setHasil] = useState<HasilImport | null>(null);

  useEffect(() => {
    if (!fokusBaru) return;
    document.getElementById(`nama-${fokusBaru}`)?.focus();
    setFokusBaru(null);
  }, [fokusBaru]);

  function resetSemua() {
    setTab("form");
    setRows([barisBaru()]);
    setErrForm({});
    setRingkasan("");
    setTempelBuka(false);
    setTempelTeks("");
    setNamaFile("");
    setKelompokFile(null);
    setErrFile([]);
    setHasil(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  function tutup() {
    if (busy) return;
    resetSemua();
    onClose();
  }

  /* ----- form ----- */

  function ubah(id: string, patch: Partial<BarisForm>) {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    setErrForm((prev) => {
      if (!prev[id]) return prev;
      const { [id]: _drop, ...sisa } = prev;
      return sisa;
    });
  }

  function tambahBaris() {
    // Kategori dan satuan ikut baris terakhir: biasanya satu kelompok barang sekaligus.
    const terakhir = rows[rows.length - 1];
    const b = barisBaru({ kategori: terakhir?.kategori ?? "", satuan: terakhir?.satuan || "pcs" });
    setRows((prev) => [...prev, b]);
    setFokusBaru(b.id);
  }

  function gandakan(r: BarisForm) {
    // Barcode harus unik, jadi tidak ikut disalin.
    const { id: _id, ...salin } = r;
    void _id;
    const b = barisBaru({ ...salin, barcode: "", stok: "" });
    setRows((prev) => {
      const i = prev.findIndex((x) => x.id === r.id);
      return [...prev.slice(0, i + 1), b, ...prev.slice(i + 1)];
    });
    setFokusBaru(b.id);
  }

  function hapusBaris(id: string) {
    setRows((prev) => (prev.length === 1 ? [barisBaru()] : prev.filter((r) => r.id !== id)));
  }

  function cocokKategori(teks: string | undefined): string {
    const t = (teks ?? "").trim().toLowerCase();
    return kategoriValid.find((k) => k.toLowerCase() === t) ?? "";
  }

  function tambahDariTempelan() {
    const baru: BarisForm[] = [];
    for (const baris of tempelTeks.split(/\r?\n/)) {
      if (!baris.trim()) continue;
      const c = baris.split("\t").map((x) => x.trim());
      if (/^nama/i.test(c[0])) continue; // baris judul
      const angka = (v?: string) => {
        const n = parseAngka(v ?? "");
        return Number.isFinite(n) ? n : 0;
      };
      baru.push(
        barisBaru({
          nama: c[0] ?? "",
          kategori: cocokKategori(c[1]),
          satuan: c[2] || "pcs",
          barcode: c[3] ?? "",
          stok: c[4] ? String(angka(c[4])) : "",
          stokMin: c[5] ? String(angka(c[5])) : "",
          hargaBeli: angka(c[6]),
          hargaJual: angka(c[7]),
        })
      );
    }
    if (baru.length === 0) return;
    setRows((prev) => [...prev.filter((r) => !kosong(r)), ...baru]);
    setTempelTeks("");
    setTempelBuka(false);
    setErrForm({});
    setRingkasan("");
  }

  const terisi = rows.filter((r) => !kosong(r));

  /** Periksa form. Mengembalikan kelompok bila semua benar, selain itu null (galat ditampilkan di baris). */
  function periksaForm(): KelompokImport | null {
    if (terisi.length === 0) {
      setRingkasan("Isi minimal satu produk.");
      return null;
    }
    const galat: Record<string, string[]> = {};
    const tambahGalat = (id: string, pesan: string) => (galat[id] = [...(galat[id] ?? []), pesan]);

    const tabel = [
      HEADER_TABEL,
      ...terisi.map((r) => [
        r.nama,
        r.kategori,
        r.merek,
        r.satuan,
        r.barcode,
        r.stok,
        r.stokMin,
        String(r.hargaBeli),
        String(r.hargaJual),
        r.induk,
        r.atribut,
      ]),
    ];
    const { items, errors } = validasiTabel(tabel, kategoriValid, barcodeTerpakai);
    for (const e of errors) {
      const r = terisi[e.baris - 2];
      if (r) tambahGalat(r.id, e.pesan);
    }
    for (const r of terisi) {
      if (r.hargaJual <= 0 && !galat[r.id]) tambahGalat(r.id, "Harga jual belum diisi.");
    }

    const ids = Object.keys(galat);
    if (ids.length > 0) {
      setErrForm(galat);
      setRingkasan(`${ids.length} produk perlu diperbaiki sebelum diimpor.`);
      document.getElementById(`baris-${ids[0]}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
      return null;
    }
    setErrForm({});
    setRingkasan("");
    return kelompokkanImport(items);
  }

  /* ----- file ----- */

  async function pilihFile(file: File | undefined) {
    setNamaFile("");
    setKelompokFile(null);
    setErrFile([]);
    if (!file) return;
    setNamaFile(file.name);
    if (file.size > MAKS_UKURAN) {
      setErrFile([{ baris: 0, pesan: "Ukuran file maksimal 2 MB." }]);
      return;
    }
    const isExcel = /\.(xlsx|xls)$/i.test(file.name);
    try {
      const { items, errors } = isExcel
        ? await bacaProdukXlsx(await file.arrayBuffer(), kategoriValid, barcodeTerpakai)
        : bacaProdukCsv(await file.text(), kategoriValid, barcodeTerpakai);
      setErrFile(errors);
      setKelompokFile(errors.length === 0 ? kelompokkanImport(items) : null);
    } catch {
      setErrFile([{ baris: 0, pesan: "File tidak dapat dibaca. Pastikan formatnya .xlsx, .xls, atau .csv." }]);
    }
  }

  /* ----- kirim ----- */

  // Mengembalikan Promise hanya saat benar-benar mengirim, supaya ImportButton
  // menampilkan "Mengimpor" hanya saat proses berjalan (bukan saat validasi gagal).
  function kirim(): Promise<void> | void {
    if (busy) return;
    const kelompok = tab === "form" ? periksaForm() : kelompokFile;
    if (!kelompok) return;
    setBusy(true);
    return onImport(kelompok)
      .then((h) => setHasil(h))
      .finally(() => setBusy(false));
  }

  // Kembali ke form dengan hanya produk yang gagal, supaya bisa diperbaiki lalu dikirim ulang.
  function perbaikiYangGagal() {
    if (!hasil) return;
    const label = new Set(hasil.gagal.map((g) => g.label.toLowerCase()));
    const sisa = rows.filter((r) => label.has((r.induk.trim() || r.nama.trim()).toLowerCase()));
    setRows(sisa.length > 0 ? sisa : [barisBaru()]);
    setTab("form");
    setHasil(null);
    setErrForm({});
    setRingkasan("");
  }

  const jumlahForm = terisi.length;
  const jumlahFile = kelompokFile ? kelompokFile.tunggal.length + kelompokFile.induk.length : 0;
  const jumlah = tab === "form" ? jumlahForm : jumlahFile;
  const bisaKirim = tab === "form" ? jumlahForm > 0 : kelompokFile !== null;

  /* ----- tampilan ----- */

  const opsiKategori = [
    { value: "", label: "Pilih kategori" },
    ...kategoriValid.map((k) => ({ value: k, label: k })),
  ];

  const tabForm = (
    <div className="space-y-3">
      <p className="text-sm text-app-muted">
        Isi data produk di bawah. Yang wajib: nama, kategori, dan harga jual. Untuk banyak produk
        sekaligus, tempel langsung dari Excel atau Google Sheets.
      </p>

      <datalist id="satuan-umum">
        {SATUAN_UMUM.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          leftIcon={<ClipboardPaste className="h-4 w-4" />}
          onClick={() => setTempelBuka((v) => !v)}
        >
          Tempel dari Excel
        </Button>
      </div>

      {tempelBuka && (
        <div className="space-y-2 rounded-xl border border-app-border bg-app-subtle/40 p-3">
          <p className="text-xs text-app-muted">
            Salin sel dari Excel/Sheets lalu tempel di sini. Urutan kolom: Nama, Kategori, Satuan,
            Barcode, Stok, Stok min, Harga beli, Harga jual.
          </p>
          <textarea
            value={tempelTeks}
            onChange={(e) => setTempelTeks(e.target.value)}
            rows={5}
            placeholder="Tempel di sini"
            className="w-full resize-y rounded-lg border border-app-border bg-transparent p-2 font-mono text-xs text-app-text placeholder:text-app-muted/70 focus:border-app-text focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setTempelBuka(false)}>
              Tutup
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={!tempelTeks.trim()}
              onClick={tambahDariTempelan}
            >
              Tambahkan ke daftar
            </Button>
          </div>
        </div>
      )}

      {ringkasan && (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 p-2.5 text-sm text-danger">
          {ringkasan}
        </p>
      )}

      <div className="space-y-3">
        {rows.map((r, i) => {
          const galat = errForm[r.id];
          return (
            <section
              key={r.id}
              id={`baris-${r.id}`}
              className={
                "rounded-xl border bg-app-surface p-3 " +
                (galat ? "border-danger/50" : "border-app-border")
              }
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <h4 className="text-sm font-medium text-app-text">Produk {i + 1}</h4>
                <div className="flex items-center gap-1">
                  <IconButton
                    size="sm"
                    label={`Gandakan produk ${i + 1}`}
                    icon={<Copy className="h-4 w-4" />}
                    onClick={() => gandakan(r)}
                    className="text-app-muted"
                  />
                  <IconButton
                    size="sm"
                    label={`Hapus produk ${i + 1}`}
                    icon={<Trash2 className="h-4 w-4" />}
                    onClick={() => hapusBaris(r.id)}
                    className="text-app-muted"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Kolom label="Nama produk *" className="col-span-2 sm:col-span-4">
                  <Input
                    id={`nama-${r.id}`}
                    value={r.nama}
                    placeholder={r.induk ? "Boleh kosong untuk varian" : "Mis. Air Mineral 600ml"}
                    onChange={(e) => ubah(r.id, { nama: e.target.value })}
                  />
                </Kolom>

                <Kolom label="Kategori *" className="col-span-2">
                  <Select
                    value={r.kategori}
                    options={opsiKategori}
                    onChange={(e) => ubah(r.id, { kategori: e.target.value })}
                  />
                </Kolom>
                <Kolom label="Satuan">
                  <Input
                    list="satuan-umum"
                    value={r.satuan}
                    onChange={(e) => ubah(r.id, { satuan: e.target.value })}
                  />
                </Kolom>
                <Kolom label="Barcode">
                  <Input
                    inputMode="numeric"
                    value={r.barcode}
                    placeholder="Opsional"
                    onChange={(e) => ubah(r.id, { barcode: e.target.value.trim() })}
                  />
                </Kolom>

                <Kolom label="Stok">
                  <Input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={r.stok}
                    placeholder="0"
                    onChange={(e) => ubah(r.id, { stok: e.target.value })}
                  />
                </Kolom>
                <Kolom label="Stok minimum">
                  <Input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={r.stokMin}
                    placeholder="0"
                    onChange={(e) => ubah(r.id, { stokMin: e.target.value })}
                  />
                </Kolom>
                <Kolom label="Harga beli">
                  <RupiahInput value={r.hargaBeli} onValueChange={(v) => ubah(r.id, { hargaBeli: v })} />
                </Kolom>
                <Kolom label="Harga jual *">
                  <RupiahInput value={r.hargaJual} onValueChange={(v) => ubah(r.id, { hargaJual: v })} />
                </Kolom>
              </div>

              <details className="mt-2" open={Boolean(r.merek || r.induk || r.atribut)}>
                <summary className="cursor-pointer select-none text-xs font-medium text-app-muted hover:text-app-text">
                  Merek dan varian (opsional)
                </summary>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <Kolom label="Merek">
                    <Input value={r.merek} onChange={(e) => ubah(r.id, { merek: e.target.value })} />
                  </Kolom>
                  <Kolom label="Varian dari produk induk">
                    <Input
                      value={r.induk}
                      placeholder="Mis. Cimory Yogurt"
                      onChange={(e) => ubah(r.id, { induk: e.target.value })}
                    />
                  </Kolom>
                  <Kolom label="Nama varian">
                    <Input
                      value={r.atribut}
                      placeholder="Mis. Strawberry"
                      onChange={(e) => ubah(r.id, { atribut: e.target.value })}
                    />
                  </Kolom>
                </div>
                <p className="mt-1.5 text-xs text-app-muted">
                  Isi "produk induk" dan "nama varian" untuk produk bervarian. Varian dengan nama
                  induk yang sama otomatis dikelompokkan.
                </p>
              </details>

              {galat && (
                <ul role="alert" className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-danger">
                  {galat.map((g, k) => (
                    <li key={k}>{g}</li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      <AddButton onClick={tambahBaris} className="w-full sm:w-auto">
        Tambah produk lagi
      </AddButton>
    </div>
  );

  const tabFile = (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-app-muted">
        Unggah file Excel (<code>.xlsx</code> / <code>.xls</code>) atau <code>.csv</code>. Baris
        tanpa kolom <code>induk</code> menjadi produk tunggal; baris dengan <code>induk</code> dan{" "}
        <code>atribut_varian</code> menjadi varian. Jika kategori kosong, akan diisi otomatis.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
          className="hidden"
          onChange={(e) => void pilihFile(e.target.files?.[0])}
        />
        <ImportButton onClick={() => inputRef.current?.click()} disabled={busy}>
          Pilih file Excel / CSV
        </ImportButton>
        <DownloadButton
          onClick={() => void unduhTemplateXlsx(kategoriValid[0])}
        >
          Template (.xlsx)
        </DownloadButton>
        {namaFile && <span className="truncate text-xs text-app-muted">{namaFile}</span>}
      </div>

      {errFile.length > 0 && (
        <div role="alert" className="rounded-lg border border-danger/30 bg-danger/5 p-3 text-sm">
          <p className="font-medium text-danger">
            {errFile.length} masalah ditemukan. Perbaiki file lalu pilih ulang.
          </p>
          <ul className="mt-1.5 max-h-40 list-disc space-y-0.5 overflow-y-auto pl-5 text-app-text">
            {errFile.slice(0, 50).map((e, i) => (
              <li key={i}>
                {e.baris > 0 ? `Baris ${e.baris}: ` : ""}
                {e.pesan}
              </li>
            ))}
          </ul>
          {errFile.length > 50 && (
            <p className="mt-1 text-xs text-app-muted">…dan {errFile.length - 50} lainnya.</p>
          )}
        </div>
      )}

      {kelompokFile && (
        <p className="rounded-lg bg-app-subtle p-3 text-sm text-app-text">
          Siap diimpor: {kelompokFile.tunggal.length} produk tunggal
          {kelompokFile.induk.length > 0 &&
            `, ${kelompokFile.induk.length} produk induk dengan ${kelompokFile.induk.reduce(
              (n, g) => n + g.varian.length,
              0
            )} varian`}
          .
        </p>
      )}
    </div>
  );

  const footer = hasil ? (
    <>
      {hasil.gagal.length > 0 && rows.some((r) => !kosong(r)) && (
        <Button type="button" variant="outline" onClick={perbaikiYangGagal}>
          Perbaiki yang gagal
        </Button>
      )}
      <Button type="button" variant="primary" onClick={tutup}>
        Selesai
      </Button>
    </>
  ) : (
    <>
      <CancelButton onClick={tutup} disabled={busy} />
      <ImportButton variant="primary" onClick={kirim} disabled={!bisaKirim}>
        {jumlah > 0 ? `Import ${jumlah} produk` : "Import"}
      </ImportButton>
    </>
  );

  return (
    <Modal
      open={open}
      onClose={tutup}
      title="Import Produk"
      size="lg"
      className="sm:max-w-3xl"
      footer={footer}
      closeOnBackdrop={false}
    >
      {hasil ? (
        <div className="space-y-2 text-sm">
          <p className="text-app-text">
            {hasil.berhasil} produk berhasil diimpor
            {hasil.gagal.length > 0 && `, ${hasil.gagal.length} gagal`}.
          </p>
          {hasil.gagal.length > 0 && (
            <ul className="max-h-48 list-disc space-y-0.5 overflow-y-auto pl-5 text-danger">
              {hasil.gagal.map((g, i) => (
                <li key={i}>
                  {g.label}: {g.pesan}
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <Tabs
          value={tab}
          onValueChange={(v) => setTab(v as "form" | "file")}
          items={[
            { id: "form", label: "Isi langsung", content: tabForm },
            { id: "file", label: "Dari file Excel / CSV", content: tabFile },
          ]}
        />
      )}
    </Modal>
  );
}