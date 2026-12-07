import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/hooks/useToast";
import { FormSheet } from "@/components/ui/FormSheet";
import { Select } from "@/components/ui/Select";
import { Pelanggan } from "@/types";
import { piutangApi } from "../api";
import { addKasbonSchema } from "../schemas";

interface AddKasbonFormProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const inputClass =
  "w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-100 dark:focus:border-neutral-500";

export function AddKasbonForm({ open, onClose, onSuccess }: AddKasbonFormProps) {
  const [pelanggan, setPelanggan] = useState<Pelanggan[]>([]);
  const [pelangganId, setPelangganId] = useState("");
  const [namaItem, setNamaItem] = useState("");
  const [qty, setQty] = useState("1");
  const [harga, setHarga] = useState("");
  const [catatan, setCatatan] = useState("");
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (open) {
      apiFetch<Pelanggan[]>("/pelanggan").then(setPelanggan).catch(() => {});
    }
  }, [open]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = addKasbonSchema.safeParse({
      pelangganId,
      namaItem,
      qty,
      harga,
      catatan,
    });
    if (!parsed.success) {
      toast.error(parsed.error.errors[0]?.message ?? "Input tidak valid");
      return;
    }

    setLoading(true);
    try {
      await piutangApi.createKasbon({
        pelangganId: parsed.data.pelangganId,
        catatan: parsed.data.catatan,
        items: [
          {
            namaItem: parsed.data.namaItem,
            qty: parsed.data.qty,
            harga: parsed.data.harga,
          },
        ],
      });
      toast.success("Kasbon berhasil ditambahkan");
      setNamaItem("");
      setHarga("");
      setCatatan("");
      onSuccess();
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menambah kasbon");
    } finally {
      setLoading(false);
    }
  };

  return (
    <FormSheet open={open} onClose={onClose} title="Catat Kasbon Baru">
      <form onSubmit={submit} className="space-y-3">
        <Select
          value={pelangganId}
          onChange={(e) => setPelangganId(e.target.value)}
          options={[
            { value: "", label: "-- Pilih Pelanggan --" },
            ...pelanggan.map((p) => ({ value: p.id, label: p.nama })),
          ]}
        />
        <input
          type="text"
          value={namaItem}
          onChange={(e) => setNamaItem(e.target.value)}
          placeholder="Nama barang / keterangan"
          className={inputClass}
        />
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min={1}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            placeholder="Qty"
            className={inputClass}
          />
          <input
            type="number"
            min={0}
            value={harga}
            onChange={(e) => setHarga(e.target.value)}
            placeholder="Harga satuan"
            className={inputClass}
          />
        </div>
        <input
          type="text"
          value={catatan}
          onChange={(e) => setCatatan(e.target.value)}
          placeholder="Catatan (opsional)"
          className={inputClass}
        />
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-neutral-200 px-4 py-2 text-sm text-neutral-700 hover:bg-neutral-50 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-40 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
          >
            {loading ? "Menyimpan..." : "Simpan Kasbon"}
          </button>
        </div>
      </form>
    </FormSheet>
  );
}
