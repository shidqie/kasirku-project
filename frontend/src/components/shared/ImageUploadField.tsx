import { ChangeEvent, useRef, useState } from "react";
import { ImagePlus, RefreshCw, Trash2, ZoomIn } from "lucide-react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

export interface EncodedImageFile {
  filename: string;
  contentType: string;
  base64: string;
  previewUrl: string;
}

interface ImageUploadFieldProps {
  label?: string;
  helperText?: string;
  maxSizeMb?: number;
  initialPreviewUrl?: string | null;
  disabled?: boolean;
  onFileReady: (file: EncodedImageFile | null) => void;
  onRemoveExisting?: () => void;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Gagal membaca file gambar."));
    reader.readAsDataURL(file);
  });
}

export function ImageUploadField({
  label = "Unggah Gambar",
  helperText,
  maxSizeMb = 2,
  initialPreviewUrl = null,
  disabled = false,
  onFileReady,
  onRemoveExisting,
}: ImageUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [zoomOpen, setZoomOpen] = useState(false);

  const activePreview = previewUrl ?? initialPreviewUrl;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError(null);
    if (!ALLOWED_TYPES.includes(file.type)) {
      setError("Format file tidak valid. Gunakan gambar JPG, PNG, atau WEBP.");
      return;
    }

    const maxBytes = maxSizeMb * 1024 * 1024;
    if (file.size > maxBytes) {
      setError(`Ukuran file terlalu besar. Maksimal ${maxSizeMb} MB.`);
      return;
    }

    setReading(true);
    try {
      const dataUrl = await readAsDataUrl(file);
      const base64 = dataUrl.includes(",") ? dataUrl.split(",")[1] : dataUrl;
      setPreviewUrl(dataUrl);
      onFileReady({
        filename: file.name,
        contentType: file.type,
        base64,
        previewUrl: dataUrl,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memproses gambar.");
    } finally {
      setReading(false);
    }
  };

  const handleClear = () => {
    setError(null);
    setPreviewUrl(null);
    onFileReady(null);
    if (!previewUrl && initialPreviewUrl && onRemoveExisting) {
      onRemoveExisting();
    }
  };

  return (
    <div className="space-y-2.5">
      {label && (
        <p className="text-xs font-medium text-app-text">{label}</p>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        disabled={disabled || reading}
        className="hidden"
      />

      {activePreview ? (
        <div className="space-y-2.5 rounded-xl border border-app-border bg-app-subtle/40 p-3">
          <div className="relative flex justify-center overflow-hidden rounded-lg bg-app-surface">
            <img
              src={activePreview}
              alt="Preview gambar"
              className="max-h-64 w-auto object-contain"
            />
            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              aria-label="Perbesar gambar"
              className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-md border border-app-border bg-app-bg/90 px-2 py-1 text-xs font-medium text-app-text shadow-xs hover:bg-app-subtle"
            >
              <ZoomIn className="h-3.5 w-3.5" />
              Perbesar
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled || reading}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={() => inputRef.current?.click()}
            >
              Ganti Gambar
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={disabled || reading}
              leftIcon={<Trash2 className="h-3.5 w-3.5" />}
              onClick={handleClear}
              className="text-danger hover:text-danger"
            >
              Hapus
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled || reading}
          onClick={() => inputRef.current?.click()}
          className="flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-app-border bg-app-subtle/30 px-4 py-6 text-center transition-colors hover:border-app-primary hover:bg-app-subtle/60 disabled:opacity-50"
        >
          <ImagePlus className="h-6 w-6 text-app-muted" />
          <span className="text-sm font-medium text-app-text">
            {reading ? "Memuat gambar..." : "Pilih file gambar"}
          </span>
          <span className="text-xs text-app-muted">
            {helperText ?? `Format JPG, PNG, atau WEBP · Maks ${maxSizeMb} MB`}
          </span>
        </button>
      )}

      {error && <Alert tone="danger">{error}</Alert>}

      <Modal
        open={zoomOpen}
        onClose={() => setZoomOpen(false)}
        title="Preview Gambar"
        size="lg"
      >
        {activePreview && (
          <div className="flex justify-center">
            <img
              src={activePreview}
              alt="Preview ukuran penuh"
              className="max-h-[70vh] w-auto rounded-lg object-contain"
            />
          </div>
        )}
      </Modal>
    </div>
  );
}
