import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApi } from "@/hooks/useApi";
import { useToast } from "@/hooks/useToast";
import { Stat, StatGroup } from "@/components/ui/Stat";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Alert } from "@/components/ui/Alert";
import { formatRupiah } from "@/lib/format";

export function TutupKasirPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const result = useApi("/sesi-kasir/aktif");
  const data = result.data as any;
  const loading = result.loading;

  const [kasFisik, setKasFisik] = useState("");
  const [catatan, setCatatan] = useState("");

  useEffect(() => {
    if (data?.status === "BUKA") {
      // Shift aktif
    }
  }, [data]);

  if (!data || loading) {
    return (
      <div>
        <h1>Tutup Kasir</h1>
        <p>Memeriksa sesi kasir...</p>
      </div>
    );
  }

  return (
    <div>
      <h1>Tutup Kasir</h1>
      <p>Sesi: {data.status}</p>
      <p>Kas fisik: {kasFisik}</p>
      <Button onClick={() => {}}>Tutup Kasir</Button>
    </div>
  );
}
