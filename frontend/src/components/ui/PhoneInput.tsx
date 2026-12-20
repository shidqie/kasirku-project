import { useRef, useState, type ChangeEvent } from "react";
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
 * Input menampilkan nomor lokal seperti "0812 3456 7890" dan menyimpan
 * digit nasional tanpa awalan. Pemanggil menambahkan +62 saat mengirim ke API.
 */
export function PhoneInput({
  value,
  onValueChange,
  maxDigits = TELEPON_MAX_DIGITS,
  leadingIcon,
  ...props
}: PhoneInputProps) {
  const ref = useRef<HTMLInputElement>(null);
  const [prefixDraft, setPrefixDraft] = useState<string | null>(null);
  const tampil = prefixDraft ?? formatTeleponInput(value);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const el = event.target;
    const raw = el.value.trim();
    if (["+", "+6", "+62", "6", "62", "0"].includes(raw)) {
      setPrefixDraft(raw);
      onValueChange("");
      return;
    }
    setPrefixDraft(null);
    const digitSebelum = el.value
      .slice(0, el.selectionStart ?? el.value.length)
      .replace(/\D/g, "").length;
    const rawDigits = el.value.replace(/\D/g, "");
    const prefixLength = rawDigits.startsWith("62")
      ? 2 + (rawDigits[2] === "0" ? 1 : 0)
      : rawDigits.startsWith("062") ? 3 : rawDigits.startsWith("0") ? 1 : 0;
    const digits = toTeleponDigits(el.value).slice(0, maxDigits);
    const nationalBeforeCursor = Math.max(0, digitSebelum - prefixLength);
    onValueChange(digits);

    requestAnimationFrame(() => {
      const input = ref.current;
      if (!input || document.activeElement !== input) return;
      const terformat = formatTeleponInput(digits);
      const targetDigits = nationalBeforeCursor + (digits ? 1 : 0);
      if (targetDigits === 0) {
        input.setSelectionRange(0, 0);
        return;
      }
      let digit = 0;
      let posisi = terformat.length;
      for (let i = 0; i < terformat.length; i += 1) {
        if (/\d/.test(terformat[i])) digit += 1;
        if (digit >= targetDigits) {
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
      onBlur={(event) => {
        setPrefixDraft(null);
        props.onBlur?.(event);
      }}
      leadingIcon={leadingIcon}
    />
  );
}
