import { toCsv } from "../../shared/csv.js";
import { buildSimplePrintableHtml } from "../../shared/pdf.js";
import { formatRupiah } from "../../shared/rupiah.js";
import { getPiutangDetail } from "./piutang.service.js";

export async function exportPiutangCsv(pelangganId: string): Promise<string> {
  const detail = await getPiutangDetail(pelangganId);
  const headers = ["Kode Bon", "Tanggal", "Total", "Terbayar", "Sisa", "Status"];
  const rows = detail.bon.map((b: { kodeBon: string; createdAt: Date; total: number; terbayar: number; sisa: number; status: string }) => [
    b.kodeBon,
    b.createdAt.toISOString(),
    b.total,
    b.terbayar,
    b.sisa,
    b.status,
  ]);
  return toCsv(headers, rows);
}

export async function exportPiutangPrintableHtml(pelangganId: string): Promise<string> {
  const detail = await getPiutangDetail(pelangganId);
  const rowsHtml = detail.bon
    .map(
      (b: { kodeBon: string; createdAt: Date; total: number; terbayar: number; sisa: number; status: string }) => `<tr>
        <td>${b.kodeBon}</td>
        <td>${new Date(b.createdAt).toLocaleDateString("id-ID")}</td>
        <td>${formatRupiah(b.total)}</td>
        <td>${formatRupiah(b.terbayar)}</td>
        <td>${formatRupiah(b.sisa)}</td>
        <td>${b.status}</td>
      </tr>`
    )
    .join("");

  return buildSimplePrintableHtml(
    `Daftar Bon — ${detail.pelanggan.nama}`,
    `<p>Total Sisa: <strong>${formatRupiah(detail.totalSisa)}</strong></p>
     <table>
       <thead>
         <tr><th>Kode Bon</th><th>Tanggal</th><th>Total</th><th>Terbayar</th><th>Sisa</th><th>Status</th></tr>
       </thead>
       <tbody>${rowsHtml}</tbody>
     </table>`
  );
}
