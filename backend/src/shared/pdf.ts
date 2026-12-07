/**
 * Generator dokumen ringkas siap cetak (HTML/text-based PDF placeholder).
 * Untuk produksi penuh dapat dihubungkan ke pdfkit / puppeteer.
 */
export function buildSimplePrintableHtml(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>
    body { font-family: system-ui, sans-serif; color: #111827; padding: 24px; }
    h1 { font-size: 18px; margin-bottom: 12px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    th, td { border: 1px solid #e5e7eb; padding: 8px; text-align: left; font-size: 13px; }
  </style>
</head>
<body>
  <h1>${title}</h1>
  ${bodyHtml}
</body>
</html>`;
}
