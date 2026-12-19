import { WifiOff } from "lucide-react";
import { Alert } from "@/components/ui/Alert";

/** Persediaan bersifat online-only: tampilkan state jelas saat perangkat offline. */
export function PersediaanOfflineState({ title = "Persediaan membutuhkan koneksi internet" }: { title?: string }) {
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center">
      <Alert tone="warning" title={title} className="max-w-md" icon={<WifiOff className="h-4 w-4" />}>
        Sambungkan perangkat ke internet untuk memuat dan menyimpan data persediaan.
      </Alert>
    </div>
  );
}
