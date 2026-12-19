import { useNavigate } from "react-router-dom";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";

export function AksesDitolakPage() {
  const navigate = useNavigate();
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-full bg-danger/10 text-danger">
        <ShieldAlert className="h-7 w-7" />
      </div>
      <div className="space-y-1">
        <h1 className="text-xl font-semibold text-app-text">Akses ditolak</h1>
        <p className="text-sm text-app-muted">
          Peran Anda tidak memiliki izin untuk membuka halaman ini. Hubungi pemilik
          atau admin bila Anda memerlukan akses.
        </p>
      </div>
      <Button variant="outline" onClick={() => navigate("/")}>
        Kembali ke Dashboard
      </Button>
    </div>
  );
}
