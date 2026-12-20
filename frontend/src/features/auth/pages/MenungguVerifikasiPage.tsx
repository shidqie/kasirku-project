import { useLocation, useNavigate } from "react-router-dom";
import { Clock, MailCheck } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { useProfilToko } from "@/lib/profileToko";
import { Alert, Button } from "@/components/ui";

type LocationState = { email?: string } | null;

export function MenungguVerifikasiPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const email = (location.state as LocationState)?.email;
  const namaToko = useProfilToko().namaToko.trim() || "Kasirku";

  return (
    <div className="flex min-h-screen flex-col bg-app-bg px-6 py-6 text-app-text md:px-10 md:py-8">
      <div className="mx-auto flex w-full max-w-sm items-center gap-2 text-sm font-medium">
        <Logo className="h-7 w-7" />
        {namaToko}
      </div>

      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
        <div className="rounded-xl border border-app-border bg-app-surface p-6 text-center">
          <MailCheck
            className="mx-auto h-8 w-8 text-success"
            aria-hidden="true"
          />
          <h1 className="mt-3 text-xl font-semibold">
            Menunggu persetujuan admin
          </h1>
          <p className="mt-1 text-sm text-app-muted">
            {email ? (
              <>
                Email <span className="font-medium text-app-text">{email}</span>{" "}
                sudah diverifikasi. Akunmu sedang menunggu persetujuan admin.
              </>
            ) : (
              "Email sudah diverifikasi. Akunmu sedang menunggu persetujuan admin."
            )}
          </p>

          <Alert tone="warning" className="mt-4 text-left">
            <span className="flex items-start gap-2">
              <Clock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Kamu belum bisa masuk sampai admin menyetujui pendaftaran. Coba
                lagi nanti.
              </span>
            </span>
          </Alert>

          <Button
            fullWidth
            className="mt-5"
            variant="outline"
            onClick={() => navigate("/login")}
          >
            Kembali ke halaman masuk
          </Button>
        </div>
      </div>
    </div>
  );
}
