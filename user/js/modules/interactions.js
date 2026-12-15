import { t } from "../i18n/i18n.js";

const initializedDocuments = new WeakSet();

export function resetFilterForm(form) {
  if (!form) return false;
  const controls = [...form.querySelectorAll("input, select")];
  for (const control of controls) {
    if (control.type === "checkbox" || control.type === "radio") {
      control.checked = control.defaultChecked;
    } else if (control.tagName === "SELECT") {
      control.selectedIndex = 0;
      if (control.options?.length) control.value = control.options[0].value;
    } else {
      control.value = "";
    }
    const eventType = control.tagName === "SELECT" ? "change" : "input";
    control.dispatchEvent(new Event(eventType, { bubbles: true }));
  }
  controls.find((control) => control.type === "search" || control.type === "text" || control.type === "date")?.focus?.();
  return true;
}

export function initializeSharedInteractions(documentRef = document) {
  if (initializedDocuments.has(documentRef)) return;
  initializedDocuments.add(documentRef);
  documentRef.addEventListener("click", (event) => {
    const button = event.target.closest?.("[data-reset-filters]");
    if (!button) return;
    const moduleId = button.dataset.resetFilters;
    if (!["customers", "products", "suppliers", "orders"].includes(moduleId)) return;
    const form = documentRef.querySelector(`#${moduleId} .module-filters`);
    if (resetFilterForm(form)) {
      button.setAttribute("aria-live", "polite");
      button.dataset.resetState = "complete";
      button.dataset.i18nKey = "Filtres effacés";
      button.textContent = t("Filtres effacés");
      window.setTimeout(() => {
        if (button.isConnected) {
          button.dataset.i18nKey = "Effacer les filtres";
          button.textContent = t("Effacer les filtres");
          button.dataset.resetState = "";
        }
      }, 1800);
    }
  });
  window.addEventListener?.("bizflow:language-changed", () => {
    documentRef.querySelectorAll("[data-reset-state][data-i18n-key]").forEach((button) => {
      button.textContent = t(button.dataset.i18nKey);
    });
  });
}
