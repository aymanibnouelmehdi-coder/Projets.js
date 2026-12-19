import { getOwnEmployeeProfile } from "../services/employee.service.js";
import { formatDate as formatLocalizedDate, getLanguage, t } from "../i18n/i18n.js";

const cleanText = (value) => typeof value === "string" || typeof value === "number"
  ? String(value).trim()
  : "";


const STATUS_LABELS = {
  active: "Actif",
  inactive: "Inactif",
  on_leave: "En congé",
  "on-leave": "En congé",
  terminated: "Terminé",
};

const ERROR_MESSAGES = {
  EMPLOYEE_ID_UNAVAILABLE: "Ce compte n’est pas associé à un profil employé vérifié. Contactez un administrateur pour configurer l’association.",
  EMPLOYEE_NOT_FOUND: "Aucun profil employé ne correspond à l’association configurée. Contactez un administrateur.",
  AMBIGUOUS_EMPLOYEE_ID: "Plusieurs profils correspondent à l’association de ce compte. Contactez un administrateur pour corriger cette configuration.",
  PERMISSION_DENIED: "L’accès à ce profil employé n’est pas autorisé.",
};

function formatDate(value) {
  const raw = cleanText(value);
  if (!raw) return "";
  const dateOnly = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const date = dateOnly
    ? new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]))
    : new Date(raw);
  if (Number.isNaN(date.getTime())) return "";
  if (dateOnly && (date.getFullYear() !== Number(dateOnly[1])
    || date.getMonth() !== Number(dateOnly[2]) - 1
    || date.getDate() !== Number(dateOnly[3]))) return "";
  return formatLocalizedDate(date);
}

function firstText(record, keys) {
  for (const key of keys) {
    const value = cleanText(record?.[key]);
    if (value) return value;
  }
  return "";
}

export function employeeProfileFields(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) return [];
  const firstName = firstText(record, ["firstName", "givenName"]);
  const lastName = firstText(record, ["lastName", "surname", "familyName"]);
  const fullName = [firstName, lastName].filter(Boolean).join(" ") || firstText(record, ["name", "fullName"]);
  const fields = [
    ["Identifiant employé", firstText(record, ["id", "employeeId"])],
    ["Prénom", firstName],
    ["Nom", lastName],
    ["Nom complet", fullName],
    ["Poste", firstText(record, ["position", "jobTitle", "title"])],
    ["Département", firstText(record, ["department", "division"])],
    ["E-mail", firstText(record, ["email"])],
    ["Téléphone", firstText(record, ["phone", "mobile", "telephone"])],
    ["Adresse", firstText(record, ["address", "streetAddress", "addressLine1"])],
    ["Ville", firstText(record, ["city", "town"])],
    ["Date d’embauche", formatDate(record.hireDate ?? record.startDate)],
    ["Statut professionnel", t(STATUS_LABELS[firstText(record, ["status", "employmentStatus"]).toLocaleLowerCase("fr")] || firstText(record, ["status", "employmentStatus"]))],
  ];
  return fields.filter(([, value]) => value);
}

export function employeeProfileErrorMessage(error) {
  return t(ERROR_MESSAGES[error] || "Le profil employé ne peut pas être chargé pour le moment.");
}

export function initializeEmployeeProfile() {
  const status = document.getElementById("employee-profile-status");
  const fields = document.getElementById("employee-profile-fields");
  const result = getOwnEmployeeProfile();
  if (!status || !fields) return result;

  fields.replaceChildren();
  if (!result.success) {
    fields.hidden = true;
    status.textContent = employeeProfileErrorMessage(result.error);
    status.dataset.state = result.error === "EMPLOYEE_ID_UNAVAILABLE" ? "unavailable" : "error";
    return result;
  }

  for (const [label, value] of employeeProfileFields(result.record)) {
    const term = document.createElement("dt");
    term.textContent = t(label === "Nom" && getLanguage() !== "fr" ? "Nom de famille" : label);
    const description = document.createElement("dd");
    description.textContent = value;
    fields.append(term, description);
  }
  fields.hidden = false;
  status.textContent = t("Consultez les informations disponibles sur votre profil professionnel.");
  status.dataset.state = "ready";
  return result;
}

if (typeof window !== "undefined") {
  window.addEventListener("bizflow:language-changed", () => initializeEmployeeProfile());
}
