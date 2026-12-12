import { useEffect, useRef, useState } from "react";
import type { ComponentPropsWithRef, MouseEvent, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Spinner } from "./Spinner";
import { variantClasses } from "./ButtonStyle";
import type { ButtonSize, ButtonVariant } from "./ButtonStyle";

export type { ButtonSize, ButtonVariant };

/** Gerakan ikon saat hover. Definisinya ada di button-animations.css */
export type IconAnim =
  | "none"
  | "rot"
  | "tilt"
  | "up"
  | "grow"
  | "shake"
  | "bounce"
  | "spin"
  | "peek"
  | "dup"
  | "out"
  | "in"
  | "scan"
  | "squeeze"
  | "ring";

/* ---------- Ukuran ----------
 * Responsif (default): compact di mobile, ukuran penuh mulai breakpoint `md`.
 * Breakpoint `md` sengaja sama dengan titik tombol ber-`icon` berubah
 * dari ikon saja menjadi ikon + teks.
 */
const sizeClasses: Record<ButtonSize, string> = {
  sm: "h-8 gap-1.5 px-3 text-xs md:h-9",
  md: "h-9 gap-1.5 px-3.5 text-sm md:h-10 md:gap-2 md:px-4",
  lg: "h-10 gap-2 px-4 text-sm md:h-11 md:px-5",
};

const iconOnlyClasses: Record<ButtonSize, string> = {
  sm: "w-8 md:w-9 !px-0",
  md: "w-9 md:w-10 !px-0",
  lg: "w-10 md:w-11 !px-0",
};

/** Di layar kecil, tombol ber-`icon` menyusut jadi lingkaran berisi ikon saja. */
const collapseClasses: Record<ButtonSize, string> = {
  sm: "max-md:w-8 max-md:!px-0",
  md: "max-md:w-9 max-md:!px-0",
  lg: "max-md:w-10 max-md:!px-0",
};

/* Ukuran tetap (perilaku lama) untuk `responsive={false}` */
const fixedSizeClasses: Record<ButtonSize, string> = {
  sm: "h-9 gap-1.5 px-3 text-xs",
  md: "h-10 gap-2 px-4 text-sm",
  lg: "h-11 gap-2 px-5 text-sm",
};

const fixedIconOnlyClasses: Record<ButtonSize, string> = {
  sm: "w-9 !px-0",
  md: "w-10 !px-0",
  lg: "w-11 !px-0",
};

const fixedCollapseClasses: Record<ButtonSize, string> = {
  sm: "max-md:w-9 max-md:!px-0",
  md: "max-md:w-10 max-md:!px-0",
  lg: "max-md:w-11 max-md:!px-0",
};

const slot = "inline-flex shrink-0 items-center justify-center";

/** Variant item dropdown: label selalu tampil, tidak menyusut jadi ikon di mobile. */
const keepLabelVariants: ButtonVariant[] = ["menu", "menuDanger"];

export interface ButtonProps
  extends Omit<ComponentPropsWithRef<"button">, "onClick"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /**
   * Compact di mobile, ukuran penuh di `md` ke atas (default: true).
   * Set `false` untuk ukuran tetap seperti sebelumnya.
   */
  responsive?: boolean;
  /** Mode sibuk manual: spinner tampil, klik diabaikan. */
  loading?: boolean;
  /** Mode sukses manual: centang tampil. */
  success?: boolean;
  /** 0 sampai 100. Mengisi latar tombol dan menampilkan persen. */
  progress?: number;
  /** Teks saat sibuk. Jika ada progress, persen ditambahkan di belakangnya. */
  loadingLabel?: string;
  /** Teks saat sukses. Jika diisi, status sukses tampil sekitar 1,5 detik. */
  successLabel?: string;
  /** Ikon utama: teks di desktop, ikon saja di mobile, bergerak saat hover. */
  icon?: ReactNode;
  iconAnim?: IconAnim;
  /** Ikon biasa tanpa animasi dan tanpa mode mobile (perilaku lama). */
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  fullWidth?: boolean;
  iconOnly?: boolean;
  /**
   * Boleh mengembalikan Promise. Jika `loadingLabel` atau `successLabel`
   * diisi, tombol otomatis berganti sibuk, sukses, lalu kembali normal.
   */
  onClick?: (e: MouseEvent<HTMLButtonElement>) => void | Promise<unknown>;
}

function CheckIcon() {
  return (
    <svg
      className="btn-pop"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12l5 5L20 7" />
    </svg>
  );
}

export function Button({
  variant = "primary",
  size = "md",
  responsive = true,
  loading = false,
  success = false,
  progress,
  loadingLabel,
  successLabel,
  icon,
  iconAnim = "none",
  leftIcon,
  rightIcon,
  fullWidth = false,
  iconOnly = false,
  className,
  children,
  disabled,
  type = "button",
  onClick,
  ...props
}: ButtonProps) {
  const [phase, setPhase] = useState<"idle" | "loading" | "success">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const isLoading = loading || phase === "loading";
  const isSuccess = !isLoading && (success || phase === "success");
  const hasProgress = isLoading && typeof progress === "number";
  const pct = hasProgress
    ? Math.round(Math.min(100, Math.max(0, progress as number)))
    : 0;
  const keepLabel = keepLabelVariants.includes(variant);
  const collapse = icon !== undefined && !iconOnly && !keepLabel;
  const lead = icon ?? leftIcon;

  const sizes = responsive ? sizeClasses : fixedSizeClasses;
  const iconOnlySizes = responsive ? iconOnlyClasses : fixedIconOnlyClasses;
  const collapseSizes = responsive ? collapseClasses : fixedCollapseClasses;

  function handleClick(e: MouseEvent<HTMLButtonElement>) {
    if (isLoading) {
      e.preventDefault();
      return;
    }
    const result = onClick?.(e);
    if (!(result instanceof Promise) || !(loadingLabel || successLabel)) return;

    setPhase("loading");
    result
      .then(() => {
        if (!mounted.current) return;
        if (successLabel) {
          setPhase("success");
          timer.current = setTimeout(() => {
            if (mounted.current) setPhase("idle");
          }, 1500);
        } else {
          setPhase("idle");
        }
      })
      .catch(() => {
        if (mounted.current) setPhase("idle");
      });
  }

  let label: ReactNode = children;
  if (isLoading && loadingLabel) {
    label = hasProgress ? `${loadingLabel} ${pct}%` : loadingLabel;
  } else if (isSuccess && successLabel) {
    label = successLabel;
  }
  const hasLabel = label !== undefined && label !== null && label !== false;

  let leading: ReactNode = null;
  if (isLoading) {
    leading = (
      <span className={slot}>
        {hasProgress && collapse && (
          <span className="text-[11px] font-medium tabular-nums md:hidden">
            {pct}
          </span>
        )}
        <span className={cn(hasProgress && collapse && "max-md:hidden")}>
          <Spinner size={16} />
        </span>
      </span>
    );
  } else if (isSuccess) {
    leading = (
      <span className={slot}>
        <CheckIcon />
      </span>
    );
  } else if (lead) {
    leading = (
      <span className={cn(slot, "btn-ic")} data-anim={iconAnim}>
        {lead}
      </span>
    );
  }

  return (
    <button
      type={type}
      disabled={disabled}
      aria-busy={isLoading || undefined}
      onClick={handleClick}
      className={cn(
        "btn-base relative isolate inline-flex items-center justify-center overflow-hidden rounded-full font-medium whitespace-nowrap select-none",
        "transition-[transform,filter,background-color,color,border-color,opacity]",
        "hover:-translate-y-px hover:brightness-110 active:scale-95",
        "motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100",
        "focus-visible:ring-2 focus-visible:ring-app-primary focus-visible:ring-offset-2 focus-visible:ring-offset-app-bg focus-visible:outline-none",
        "disabled:pointer-events-none disabled:opacity-50 disabled:hover:translate-y-0",
        isLoading && "cursor-progress",
        variantClasses[variant],
        sizes[size],
        iconOnly && iconOnlySizes[size],
        collapse && collapseSizes[size],
        fullWidth && "w-full",
        className
      )}
      {...props}
    >
      {hasProgress && (
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-0 -z-10 bg-current opacity-15 transition-[width] duration-100 ease-linear"
          style={{ width: `${pct}%` }}
        />
      )}

      {leading}

      {hasLabel &&
        (collapse ? <span className="max-md:sr-only">{label}</span> : label)}

      {!isLoading && !isSuccess && rightIcon && (
        <span className={slot}>{rightIcon}</span>
      )}
    </button>
  );
}