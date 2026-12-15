import { t } from "../i18n/i18n.js";

/** Render record details in the shared User workspace dialog. */
export function showRecordDetails({ title, fields = [], items = null } = {}) {
  const dialog = document.getElementById("record-details-dialog");
  const titleNode = document.getElementById("record-details-title");
  const body = document.getElementById("record-details-body");
  if (!dialog || !titleNode || !body) return false;

  titleNode.textContent = String(title || t("Détails"));
  body.replaceChildren();
  const details = document.createElement("dl");
  details.className = "record-detail-list";
  fields.forEach(([label, value]) => {
    if (value === undefined || value === null || value === "") return;
    const term = document.createElement("dt");
    term.textContent = t(String(label));
    const description = document.createElement("dd");
    description.textContent = String(value);
    details.append(term, description);
  });
  body.append(details);

  if (Array.isArray(items)) {
    const heading = document.createElement("h3");
    heading.textContent = t("Articles");
    const list = document.createElement("ul");
    list.className = "order-detail-items";
    items.forEach((value) => {
      const line = document.createElement("li");
      line.textContent = String(value);
      list.append(line);
    });
    body.append(heading, list);
  }
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
  return true;
}
