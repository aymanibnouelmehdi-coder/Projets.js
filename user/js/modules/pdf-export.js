import { formatDate, getLanguage, t } from "../i18n/i18n.js";

const escapeHtml = (value) => String(value ?? "")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;")
  .replaceAll('"', "&quot;")
  .replaceAll("'", "&#39;");

export function buildPdfDocument({ title, filename, headers, rows, language = getLanguage(), generatedAt = new Date() }) {
  const direction = language === "ar" ? "rtl" : "ltr";
  const orientation = headers.length >= 7 ? "landscape" : "portrait";
  const generated = formatDate(generatedAt, { dateStyle: "full" });
  const headerCells = headers.map((heading) => `<th scope="col">${escapeHtml(heading)}</th>`).join("");
  const bodyRows = rows.length
    ? rows.map((row) => `<tr>${headers.map((_, index) => `<td>${escapeHtml(row[index])}</td>`).join("")}</tr>`).join("")
    : `<tr><td class="empty" colspan="${Math.max(1, headers.length)}">—</td></tr>`;
  const safeTitle = escapeHtml(title);
  const safeFilename = escapeHtml(filename);
  return `<!doctype html>
<html lang="${escapeHtml(language)}" dir="${direction}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${safeFilename}</title>
  <style>
    @page { size: A4 ${orientation}; margin: 12mm; }
    * { box-sizing: border-box; }
    body { margin: 0; color: #1e293b; font: 10pt/1.45 Inter, Arial, "Noto Sans Arabic", sans-serif; }
    .toolbar { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin: 0 auto 18px; padding: 12px 16px; background: #f0fdfa; color: #134e4a; font: 10pt Arial, sans-serif; }
    .toolbar strong { font-size: 11pt; }
    .toolbar button { border: 0; border-radius: 6px; padding: 8px 12px; background: #0f766e; color: white; font-weight: 700; cursor: pointer; }
    main { width: 100%; }
    h1 { margin: 0 0 5px; color: #134e4a; font-size: 19pt; }
    .generated { margin: 0 0 18px; color: #64748b; font-size: 9pt; }
    table { width: 100%; border-collapse: collapse; table-layout: auto; }
    thead { display: table-header-group; }
    th, td { padding: 7px 8px; border: 1px solid #dbe4ea; text-align: start; vertical-align: top; overflow-wrap: anywhere; }
    th { background: #0f766e; color: white; font-size: 8.5pt; }
    tbody tr:nth-child(even) { background: #f8fafc; }
    tr { break-inside: avoid; }
    .empty { color: #64748b; text-align: center; }
    @media print { .toolbar { display: none; } body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
    @media screen { body { max-width: 210mm; min-height: 297mm; margin: 24px auto; padding: 18mm; background: white; box-shadow: 0 4px 24px #0f172a22; } }
    @media screen and (max-width: 600px) { body { min-height: 100vh; margin: 0; padding: 16px; box-shadow: none; } .toolbar { flex-direction: column; align-items: stretch; } }
  </style>
</head>
<body>
  <div class="toolbar"><strong>${escapeHtml(t("Le PDF est prêt. Choisissez « Enregistrer au format PDF » dans la boîte d’impression."))}</strong><button type="button" onclick="window.print()">${escapeHtml(t("Imprimer / Enregistrer en PDF"))}</button></div>
  <main><h1>${safeTitle}</h1><p class="generated">${escapeHtml(t("Généré le {date}", { date: generated }))}</p>
  <table><thead><tr>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table></main>
</body>
</html>`;
}

export function exportPdf(options) {
  const printWindow = window.open("", "_blank");
  if (!printWindow) return false;
  printWindow.document.open();
  printWindow.document.write(buildPdfDocument(options));
  printWindow.document.close();
  const print = () => {
    printWindow.focus();
    printWindow.print();
  };
  if (printWindow.document.readyState === "complete") window.setTimeout(print, 200);
  else printWindow.addEventListener("load", print, { once: true });
  return true;
}
