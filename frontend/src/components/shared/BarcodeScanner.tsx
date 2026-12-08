import { useState } from "react";
import { ScanBarcode } from "lucide-react";
import { Button, Input } from "@/components/ui";

interface BarcodeScannerProps {
  onScan: (code: string) => void;
}

export function BarcodeScanner({ onScan }: BarcodeScannerProps) {
  const [code, setCode] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    onScan(code.trim());
    setCode("");
  };

  return (
    <form onSubmit={handleSubmit} className="flex gap-2">
      <div className="flex-1">
        <Input
          type="text"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="Scan / ketik barcode atau SKU..."
          aria-label="Scan barcode atau SKU"
          leadingIcon={<ScanBarcode className="h-4 w-4" />}
        />
      </div>
      <Button type="submit">Cari</Button>
    </form>
  );
}
