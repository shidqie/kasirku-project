import { useRef, type ChangeEvent } from "react";
import {
  TELEPON_MAX_DIGITS,
  formatTeleponInput,
  toTeleponDigits,
} from "@/lib/validation";
import { Input, type InputProps } from "./Input";

export interface PhoneInputProps
  extends Omit<
    InputProps,
    "value" | "onChange" | "type" | "inputMode" | "defaultValue"
  > {
  /** Digit nasional tanpa prefix 0/62, mis. "81234567890". */
  value: string;
  onValueChange: (digits: string) => void;
  /** Maksimal digit nasional, default TELEPON_MAX_DIGITS. */
  maxDigits?: number;
}

/**
 * Input nomor Indonesia: menampilkan "812 3456 7890", menyimpan digit nasional.
 * Prefix +62 menjadi ikon tetap, jadi nilai yang dikirim selalu bisa dirakit
 * menjadi "+62" + digit yang sama seperti skema pelanggan/supplier.
 */
export function PhoneInput({
  value,
  onValueChange,
  maxDigits = TELEPON_MAX_DIGITS,
  leadingIcon,
  ...props
}: PhoneInputProps) {
  const ref = useRef<HTMLInputElement>(null);
  const tampil = formatTeleponInput(value);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const el = event.target;
    const digitSebelum = el.value
      .slice(0, el.selectionStart ?? el.value.length)
      .replace(/\D/g, "").length;
    const digits = toTeleponDigits(el.value).slice(0, maxDigits);
    onValueChange(digits);

    requestAnimationFrame(() => {
      const input = ref.current;
      if (!input) return;
      const terformat = formatTeleponInput(digits);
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
      type="tel"
      inputMode="numeric"
      autoComplete="tel-national"
      value={tampil}
      onChange={handleChange}
      leadingIcon={leadingIcon ?? <span className="text-sm font-medium">+62</span>}
    />
  );
}
