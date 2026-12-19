import assert from "node:assert/strict";
import { buildPdfDocument, exportPdf } from "../modules/pdf-export.js";

const options = {
  title: "Liste des clients",
  filename: "clients",
  headers: ["Nom", "Entreprise", "E-mail", "Téléphone", "Adresse", "Ville", "Date"],
  rows: [["Élodie <Martin>", 'SARL "Atlas" & fils', "elodie@example.test", "+212 600", "1 Rue", "Rabat", "15 décembre"], ["سلمى", "مراكش", "s@example.test", "+212 1", "شارع", "مراكش", "15 ديسمبر"]],
  language: "ar",
  generatedAt: new Date("2026-12-15T12:00:00Z"),
};
const html = buildPdfDocument(options);
assert.match(html, /<html lang="ar" dir="rtl">/);
assert.match(html, /@page \{ size: A4 landscape;/, "Wide tables use landscape A4 for readability");
assert.match(html, /<title>clients<\/title>/);
assert.match(html, /Élodie &lt;Martin&gt;/);
assert.match(html, /SARL &quot;Atlas&quot; &amp; fils/);
assert.match(html, /سلمى/);
assert.match(html, /Enregistrer au format PDF/);
assert.doesNotMatch(html, /<Martin>/, "Record values are escaped as text");

let written = "";
let printed = 0;
const popup = {
  document: {
    readyState: "complete",
    open() {},
    write(value) { written = value; },
    close() {},
  },
  focus() {},
  print() { printed += 1; },
};
globalThis.window = {
  open() { return popup; },
  setTimeout(callback) { callback(); },
};
assert.equal(exportPdf(options), true, "A user action opens a printable PDF view");
assert.equal(written, html);
assert.equal(printed, 1, "The browser print dialog is invoked");

console.info("[BizFlow] PDF print document formatting, escaping, Arabic direction, filename and print invocation passed.");
