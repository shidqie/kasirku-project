export interface Supplier {
  id: string;
  nama: string;
  telepon: string | null;
  aktif: boolean;
  createdAt: string;
  updatedAt: string;
  kategori: string[];
  hari: number[];
  jumlahDokumen: number;
}

export interface SupplierPayload {
  nama: string;
  telepon?: string | null;
  kategori?: string[];
  hari?: number[];
  aktif?: boolean;
}
