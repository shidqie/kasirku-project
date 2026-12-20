import { useRef, type ChangeEvent } from "react";
import { formatAngka } from "@/lib/format";
import { RUPIAH_MAX, parseRupiah } from "@/lib/validation";
import { Input, type InputProps } from "./Input";

export interface RupiahInputProps
  extends Omit<
    InputProps,
    "value" | "onChange" | "type" | "inputMode" | "defaultValue"
  > {
  /** Nilai integer rupiah (bukan string terformat). */
  value: number;
  onValueChange: (value: number) => void;
  /** Batas atas nominal, default RUPIAH_MAX. */
  max?: number;
}

/**
 * Input nominal rupiah yang menampilkan format `Rp 1.500` saat mengetik,
 * tetapi selalu mengirim integer ke pemanggil.
 *
 * Dibuat terpisah dari `Input` karena kontrak `onChange` milik `Input`
 * mengirim string mentah, sedangkan komponen ini harus mempertahankan
 * posisi kursor dan mem-parse paste seperti "Rp 12.500,00".
 */
export function RupiahInput({
  value,
  onValueChange,
  max = RUPIAH_MAX,
  leadingIcon,
  ...props
}: RupiahInputProps) {
  const ref = useRef<HTMLInputElement>(null);
  const tampil = value > 0 ? formatAngka(value) : "";

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const el = event.target;
    const kursor = el.selectionStart ?? el.value.length;
    // Hitung berapa digit sebelum kursor agar posisi tidak melompat.
    const digitSebelum = el.value.slice(0, kursor).replace(/\D/g, "").length;

    const berikutnya = Math.min(parseRupiah(el.value), max);
    onValueChange(berikutnya);

    // Kembalikan kursor setelah React merender nilai terformat.
    requestAnimationFrame(() => {
      const input = ref.current;
      if (!input || document.activeElement !== input) return;
      const terformat = berikutnya > 0 ? formatAngka(berikutnya) : "";
      if (digitSebelum === 0) {
        input.setSelectionRange(0, 0);
        return;
      }
      let digit = 0;
      let posisi = terformat.length;
      for (let i = 0; i < terformat.length; i += 1) {
        if (/\d/.test(terformat[i])) digit += 1;
        if (digit >= digitSebelum) {
          posisi = i + 1;
          break;
        }
      }
      input.setSelectionRange(posisi, posisi);
    });
  };

  return (
    <Input
      {...props}
      ref={ref}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={tampil}
      onChange={handleChange}
      leadingIcon={leadingIcon ?? <span className="text-sm">Rp</span>}
    />
  );
}
