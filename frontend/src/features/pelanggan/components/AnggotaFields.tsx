import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { Input, type InputVariant } from "@/components/ui/Input";
import {
  NAMA_ANGGOTA_MAX,
  cekAnggota,
  type AnggotaDraft,
} from "@/features/pelanggan/schemas";

interface AnggotaFieldsProps {
  value: AnggotaDraft[];
  onChange: (next: AnggotaDraft[]) => void;
  disabled?: boolean;
  variant?: InputVariant;
  /** Awalan id input agar unik di antara dua form. */
  idPrefix: string;
}

/**
 * Bagian "Nama Anggota" dinamis untuk form Tambah/Edit Pelanggan.
 * Dipakai kedua form supaya perilaku tambah/hapus dan validasi sama.
 */
export function AnggotaFields({
  value,
  onChange,
  disabled,
  variant = "underline",
  idPrefix,
}: AnggotaFieldsProps) {
  const errors = cekAnggota(value);

  const ubah = (index: number, nama: string) => {
    onChange(value.map((a, i) => (i === index ? { ...a, nama } : a)));
  };

  const tambah = () => onChange([...value, { nama: "" }]);

  const hapus = (index: number) => {
    onChange(value.filter((_, i) => i !== index));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium text-app-text">Nama Anggota</span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={tambah}
          disabled={disabled}
          leftIcon={<Plus size={14} aria-hidden="true" />}
        >
          Tambah
        </Button>
      </div>
      <p className="text-xs text-app-muted">
        Opsional. Anggota bisa ikut disebut saat transaksi atau kasbon.
      </p>

      {value.length === 0 ? (
        <p className="text-xs text-app-muted">Belum ada anggota.</p>
      ) : (
        <ul className="space-y-2">
          {value.map((anggota, index) => {
            const inputId = `${idPrefix}-anggota-${index}`;
            const error = errors[index];
            return (
              <li key={anggota.id ?? `baru-${index}`} className="space-y-1">
                <div className="flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <Input
                      id={inputId}
                      variant={variant}
                      value={anggota.nama}
                      onChange={(e) => ubah(index, e.target.value)}
                      placeholder={`Nama anggota ${index + 1}`}
                      maxLength={NAMA_ANGGOTA_MAX}
                      autoComplete="off"
                      disabled={disabled}
                      invalid={!!error}
                      aria-describedby={error ? `${inputId}-error` : undefined}
                    />
                  </div>
                  <IconButton
                    label={`Hapus anggota ${index + 1}`}
                    icon={<X size={16} aria-hidden="true" />}
                    variant="ghost"
                    onClick={() => hapus(index)}
                    disabled={disabled}
                  />
                </div>
                {error ? (
                  <p id={`${inputId}-error`} role="alert" className="text-xs text-danger">
                    {error}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
