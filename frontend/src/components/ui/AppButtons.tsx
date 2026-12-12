import type { ReactNode } from "react";
import {
  Banknote,
  Clock,
  Copy,
  Download,
  Eye,
  FileInput,
  FileOutput,
  FileText,
  Filter,
  MessageCircle,
  Pencil,
  Plus,
  Printer,
  Save,
  ScanBarcode,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "./Button";
import type { ButtonProps, ButtonVariant, IconAnim } from "./Button";

type AppButtonProps = Omit<ButtonProps, "icon" | "iconAnim"> & {
  /** Ganti ikon bawaan dengan ikon apa saja (komponen, SVG, gambar). */
  icon?: ReactNode;
  /** Ganti gerakan ikon saat hover. `none` untuk mematikan. */
  iconAnim?: IconAnim;
  /** Hanya ikon, tanpa label. Cocok untuk kolom Aksi di tabel. */
  iconOnly?: boolean;
  /**
   * Label hanya tampil di layar `sm` ke atas. Di HP tombol jadi ikon saja,
   * di layar lebar ikon dan teks tampil bersama.
   */
  responsive?: boolean;
};

interface Preset {
  name: string;
  label: string;
  icon: ReactNode;
  anim: IconAnim;
  variant: ButtonVariant;
  loadingLabel?: string;
  successLabel?: string;
}

function createAppButton(p: Preset) {
  function AppButton({
    icon,
    iconAnim,
    responsive = false,
    children,
    ...props
  }: AppButtonProps) {
    const label = children ?? p.label;
    const iconOnly = props.iconOnly === true;
    const hideLabel = iconOnly || responsive;

    // Teks di dalam tombol:
    // - iconOnly: tidak ada label sama sekali
    // - responsive: label disembunyikan di HP, tampil mulai `sm`
    // - biasa: label selalu tampil
    let content: ReactNode = label;
    if (iconOnly) {
      content = null;
    } else if (responsive) {
      content = <span className="hidden sm:inline">{label}</span>;
    }

    // Saat label disembunyikan, ikon butuh nama yang bisa dibaca screen reader
    // dan tooltip supaya pengguna tahu fungsinya.
    const a11yName = typeof label === "string" ? label : p.label;
    const a11yProps = hideLabel
      ? {
          "aria-label": props["aria-label"] ?? a11yName,
          title: props.title ?? a11yName,
        }
      : {};

    return (
      <Button
        variant={p.variant}
        icon={icon ?? p.icon}
        iconAnim={iconAnim ?? p.anim}
        loadingLabel={iconOnly ? undefined : p.loadingLabel}
        successLabel={iconOnly ? undefined : p.successLabel}
        {...a11yProps}
        {...props}
      >
        {content}
      </Button>
    );
  }
  AppButton.displayName = p.name;
  return AppButton;
}

const ic = 18;

export const AddButton = createAppButton({
  name: "AddButton",
  label: "Tambah",
  icon: <Plus size={ic} />,
  anim: "rot",
  variant: "outline",
});

export const CancelButton = createAppButton({
  name: "CancelButton",
  label: "Batal",
  icon: <X size={ic} />,
  anim: "rot",
  variant: "outline",
});

export const DeleteButton = createAppButton({
  name: "DeleteButton",
  label: "Hapus",
  icon: <Trash2 size={ic} />,
  anim: "shake",
  variant: "danger",
});

/* Tombol berprogres: kirim prop `progress` (0 sampai 100) saat prosesnya berjalan. */

export const ExportButton = createAppButton({
  name: "ExportButton",
  label: "Export",
  icon: <FileOutput size={ic} />,
  anim: "out",
  variant: "outline",
  loadingLabel: "Mengekspor",
  successLabel: "Terekspor",
});

export const ImportButton = createAppButton({
  name: "ImportButton",
  label: "Import",
  icon: <FileInput size={ic} />,
  anim: "in",
  variant: "outline",
  loadingLabel: "Mengimpor",
  successLabel: "Terimpor",
});

export const DownloadButton = createAppButton({
  name: "DownloadButton",
  label: "Download",
  icon: <Download size={ic} />,
  anim: "bounce",
  variant: "outline",
  loadingLabel: "Mengunduh",
  successLabel: "Selesai",
});

export const DownloadPdfButton = createAppButton({
  name: "DownloadPdfButton",
  label: "Download PDF",
  icon: <FileText size={ic} />,
  anim: "bounce",
  variant: "outline",
  loadingLabel: "Membuat PDF",
  successLabel: "PDF siap",
});

export const ScannerButton = createAppButton({
  name: "ScannerButton",
  label: "Scanner",
  icon: <ScanBarcode size={ic} />,
  anim: "scan",
  variant: "outline",
});

export const FilterButton = createAppButton({
  name: "FilterButton",
  label: "Filter",
  icon: <Filter size={ic} />,
  anim: "squeeze",
  variant: "outline",
});

export const PendingButton = createAppButton({
  name: "PendingButton",
  label: "Pending",
  icon: <Clock size={ic} />,
  anim: "spin",
  variant: "warning",
});

export const EditButton = createAppButton({
  name: "EditButton",
  label: "Edit",
  icon: <Pencil size={ic} />,
  anim: "tilt",
  variant: "outline",
});

/** Untuk cetak struk: <PrintButton>Cetak Struk</PrintButton> */
export const PrintButton = createAppButton({
  name: "PrintButton",
  label: "Cetak",
  icon: <Printer size={ic} />,
  anim: "up",
  variant: "outline",
  loadingLabel: "Mencetak",
  successLabel: "Tercetak",
});

export const DetailButton = createAppButton({
  name: "DetailButton",
  label: "Detail",
  icon: <Eye size={ic} />,
  anim: "peek",
  variant: "outline",
});

export const DuplicateButton = createAppButton({
  name: "DuplicateButton",
  label: "Duplikat",
  icon: <Copy size={ic} />,
  anim: "dup",
  variant: "outline",
});

/** Lucide tidak punya logo WhatsApp. Ganti lewat prop `icon` jika perlu. */
export const WhatsAppButton = createAppButton({
  name: "WhatsAppButton",
  label: "Chat WA",
  icon: <MessageCircle size={ic} />,
  anim: "ring",
  variant: "successSoft",
  loadingLabel: "Membuka WhatsApp",
  successLabel: "Terbuka",
});

export const SaveButton = createAppButton({
  name: "SaveButton",
  label: "Simpan",
  icon: <Save size={ic} />,
  anim: "grow",
  variant: "primary",
  loadingLabel: "Menyimpan",
});

export const PayButton = createAppButton({
  name: "PayButton",
  label: "Lunasi",
  icon: <Banknote size={ic} />,
  anim: "grow",
  variant: "success",
  loadingLabel: "Memproses",
  successLabel: "Lunas",
});