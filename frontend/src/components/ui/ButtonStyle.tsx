export type ButtonVariant =
  | "primary"
  | "secondary"
  | "outline"
  | "ghost"
  | "danger"
  | "warning"
  | "success"
  | "successSoft"
  | "successOutline"
  | "dangerOutline"
  | "menu"
  | "menuDanger";

export type ButtonSize = "sm" | "md" | "lg";

export const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-app-primary text-app-primary-fg hover:opacity-90",

  secondary:
    "bg-app-subtle text-app-text hover:bg-app-subtle/70",

  outline:
    "border border-app-border bg-transparent text-app-text hover:bg-app-subtle",

  ghost:
    "bg-transparent text-app-text hover:bg-app-subtle",

  danger:
    "bg-danger text-white hover:bg-danger/90",

  warning:
    "bg-amber-500 text-amber-950 hover:bg-amber-500/90",

  success:
    "bg-emerald-600 text-white hover:bg-emerald-600/90",

  successSoft:
    "border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-400",

  successOutline:
    "border border-emerald-500/40 bg-transparent text-emerald-700 hover:bg-emerald-500/10 dark:text-emerald-400",

  dangerOutline:
    "border border-danger/40 bg-transparent text-danger hover:bg-danger/10",

  // Item dropdown: baris penuh, rata kiri, tanpa bentuk pil dan tanpa efek angkat.
  // Label tetap tampil di HP (lihat `keepLabel` di Button.tsx).
  menu:
    "!w-full !justify-start !rounded-none bg-transparent text-app-text " +
    "hover:bg-app-subtle active:bg-app-subtle " +
    "hover:!translate-y-0 hover:!brightness-100 active:!scale-100",

  menuDanger:
    "!w-full !justify-start !rounded-none bg-transparent text-danger " +
    "hover:bg-danger/10 active:bg-danger/15 " +
    "hover:!translate-y-0 hover:!brightness-100 active:!scale-100",
};