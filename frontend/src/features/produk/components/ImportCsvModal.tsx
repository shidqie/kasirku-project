import { useRef, useState } from "react";
import { CancelButton, DownloadButton, ImportButton } from "@/components/ui/AppButtons";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import {
  bacaProdukCsv,
  buatTemplateCsv,
  kelompokkanImport,
  unduhCsv,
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
  onImport: (kelompok: KelompokImport) => Promise<HasilImport>;
};

const MAKS_UKURAN = 2 * 1024 * 1024;

export function ImportCsvModal({ open, onClose, kategoriValid, onImport }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [namaFile, setNamaFile] = useState("");
  const [kelompok, setKelompok] = useState<KelompokImport | null>(null);
  const [errors, setErrors] = useState<ErrorImport[]>([]);
  const [busy, setBusy] = useState(false);
  const [hasil, setHasil] = useState<HasilImport | null>(null);

  function reset() {
    setNamaFile("");
    setKelompok(null);
    setErrors([]);
    setHasil(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  function tutup() {
    if (busy) return;
    reset();
    onClose();
  }

  async function pilihFile(file: File | undefined) {
    reset();
    if (!file) return;
    setNamaFile(file.name);
    if (file.size > MAKS_UKURAN) {
      setErrors([{ baris: 0, pesan: "Ukuran file maksimal 2 MB." }]);
      return;
    }
    const teks = await file.text();
    const { items, errors: errs } = bacaProdukCsv(teks, kategoriValid);
    setErrors(errs);
    setKelompok(errs.length === 0 ? kelompokkanImport(items) : null);
  }

  async function kirim() {
    if (!kelompok || busy) return;
    setBusy(true);
    try {
      setHasil(await onImport(kelompok));
    } finally {
      setBusy(false);
    }
  }

  const jumlahVarian = kelompok?.induk.reduce((n, g) => n + g.varian.length, 0) ?? 0;
  const total = (kelompok?.tunggal.length ?? 0) + (kelompok?.induk.length ?? 0);

  return (
    <Modal open={open} onClose={tutup} title="Impor Produk dari CSV">
      <div className="space-y-4">
        {!hasil && (
          <>
            <p className="text-sm leading-relaxed text-app-muted">
              Unggah file CSV dengan kolom yang sama seperti hasil ekspor. Baris tanpa kolom{" "}
              <code>induk</code> menjadi produk tunggal; baris dengan <code>induk</code> dan{" "}
              <code>atribut_varian</code> menjadi varian. Impor selalu menambah produk baru, tidak
              mengubah produk yang sudah ada.
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={inputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => void pilihFile(e.target.files?.[0])}
              />
              <ImportButton onClick={() => inputRef.current?.click()} disabled={busy}>
                Pilih file CSV
              </ImportButton>
              <DownloadButton
                onClick={() => unduhCsv("template-produk.csv", buatTemplateCsv(kategoriValid[0]))}
              >
                Template
              </DownloadButton>
              {namaFile && <span className="truncate text-xs text-app-muted">{namaFile}</span>}
            </div>

            {errors.length > 0 && (
              <div role="alert" className="rounded-lg border border-danger/30 bg-danger/5 p-3 text-sm">
                <p className="font-medium text-danger">
                  {errors.length} masalah ditemukan. Perbaiki file lalu pilih ulang.
                </p>
                <ul className="mt-1.5 max-h-40 list-disc space-y-0.5 overflow-y-auto pl-5 text-app-text">
                  {errors.slice(0, 50).map((e, i) => (
                    <li key={i}>{e.baris > 0 ? `Baris ${e.baris}: ` : ""}{e.pesan}</li>
                  ))}
                </ul>
                {errors.length > 50 && (
                  <p className="mt-1 text-xs text-app-muted">…dan {errors.length - 50} lainnya.</p>
                )}
              </div>
            )}

            {kelompok && (
              <p className="rounded-lg bg-app-subtle p-3 text-sm text-app-text">
                Siap diimpor: {kelompok.tunggal.length} produk tunggal
                {kelompok.induk.length > 0 &&
                  `, ${kelompok.induk.length} produk induk dengan ${jumlahVarian} varian`}
                .
              </p>
            )}
          </>
        )}

        {hasil && (
          <div className="space-y-2 text-sm">
            <p className="text-app-text">
              {hasil.berhasil} produk berhasil diimpor
              {hasil.gagal.length > 0 && `, ${hasil.gagal.length} gagal`}.
            </p>
            {hasil.gagal.length > 0 && (
              <ul className="max-h-40 list-disc space-y-0.5 overflow-y-auto pl-5 text-danger">
                {hasil.gagal.map((g, i) => (
                  <li key={i}>
                    {g.label}: {g.pesan}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          {hasil ? (
            <Button type="button" variant="primary" onClick={tutup}>
              Selesai
            </Button>
          ) : (
            <>
              <CancelButton onClick={tutup} disabled={busy} />
              <ImportButton variant="primary" onClick={kirim} disabled={!kelompok}>
                {total > 0 ? `Import ${total} produk` : "Import"}
              </ImportButton>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}