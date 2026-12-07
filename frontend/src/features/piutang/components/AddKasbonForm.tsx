import { useEffect, useId, useState } from "react";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/hooks/useToast";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { FormSheet } from "@/components/ui/FormSheet";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Pelanggan } from "@/types";
import { piutangApi } from "../api";
import { addKasbonSchema } from "../schemas";

interface AddKasbonFormProps {
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

export function AddKasbonForm({ open, onClose, onSuccess }: AddKasbonFormProps) {
  const uid = useId();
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
        <Field label="Pelanggan" htmlFor={`${uid}-pelanggan`}>
          <Select
            id={`${uid}-pelanggan`}
            value={pelangganId}
            onChange={(e) => setPelangganId(e.target.value)}
            options={[
              { value: "", label: "-- Pilih Pelanggan --" },
              ...pelanggan.map((p) => ({ value: p.id, label: p.nama })),
            ]}
          />
        </Field>

        <Field label="Nama barang / keterangan" htmlFor={`${uid}-nama-item`}>
          <Input
            id={`${uid}-nama-item`}
            type="text"
            value={namaItem}
            onChange={(e) => setNamaItem(e.target.value)}
            placeholder="Nama barang / keterangan"
          />
        </Field>

        <div className="grid grid-cols-2 gap-2">
          <Field label="Qty" htmlFor={`${uid}-qty`}>
            <Input
              id={`${uid}-qty`}
              type="number"
              min={1}
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              placeholder="Qty"
            />
          </Field>
          <Field label="Harga satuan" htmlFor={`${uid}-harga`}>
            <Input
              id={`${uid}-harga`}
              type="number"
              min={0}
              value={harga}
              onChange={(e) => setHarga(e.target.value)}
              placeholder="Harga satuan"
            />
          </Field>
        </div>

        <Field label="Catatan (opsional)" htmlFor={`${uid}-catatan`}>
          <Input
            id={`${uid}-catatan`}
            type="text"
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
            placeholder="Catatan (opsional)"
          />
        </Field>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={loading}>
            Batal
          </Button>
          <Button type="submit" loading={loading}>
            Simpan Kasbon
          </Button>
        </div>
      </form>
    </FormSheet>
  );
}
