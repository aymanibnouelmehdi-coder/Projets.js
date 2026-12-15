import { appConfig } from "../config/app.config.js";
import { initializeUserData } from "../services/data.service.js";
import { getCurrentSession, logout } from "../services/auth.service.js";
import { initializeEmployeeProfile, employeeProfileErrorMessage } from "../modules/employee-profile.js";
import { initializeDashboard } from "../modules/dashboard.js";
import { initializeCustomersModule } from "../modules/customers.js";
import { initializeProductsModule } from "../modules/products.js";
import { initializeSuppliersModule } from "../modules/suppliers.js";
import { initializeOrdersModule } from "../modules/orders.js";
import { initializeSharedInteractions } from "../modules/interactions.js";
import { initializeI18n, t } from "../i18n/i18n.js";
import { initializeThemeToggle } from "../modules/theme-toggle.js";

let initializationPromise = null;

export function initializeUserApp() {
  if (!initializationPromise) initializationPromise = initializeUserAppOnce();
  return initializationPromise;
}

async function initializeUserAppOnce() {
  const session = getCurrentSession();

  if (!session || session.role !== "user") {
    window.location.replace("../index.html");
    return { success: false, error: "UNAUTHENTICATED" };
  }

  const mainContent = document.getElementById(appConfig.mainContentId);

  if (!mainContent) {
    console.warn(
      `[${appConfig.applicationName}] Le conteneur principal "${appConfig.mainContentId}" est introuvable.`,
    );
    return { success: false, error: "MainContentNotFound" };
  }

  initializeI18n();
  initializeThemeToggle();
  const profileNames = document.querySelectorAll(".user-profile-name, .navbar-profile-name");
  const profileRoles = document.querySelectorAll(".user-profile-role, .navbar-profile-role");
  profileNames.forEach((element) => {
    element.textContent = session.displayName;
  });
  const profileAvatar = document.querySelector(".navbar-profile-avatar");
  if (profileAvatar) {
    const displayName = String(session.displayName || "").trim().normalize("NFC");
    profileAvatar.textContent = Array.from(displayName)[0]?.toLocaleUpperCase() || "";
  }
  profileRoles.forEach((element) => {
    element.textContent = t("Utilisateur");
  });

  const logoutButton = document.querySelector(".logout-action");
  if (logoutButton) {
    logoutButton.addEventListener("click", () => {
      logout();
      window.location.replace("../index.html");
    });
  }

  try {
    const dataReport = await initializeUserData();
    const employeeProfile = initializeEmployeeProfile();
    setOrderEmployeeOption(
      employeeProfile.success ? employeeProfile.record : null,
      employeeProfile.success ? null : employeeProfileErrorMessage(employeeProfile.error),
    );
    window.addEventListener("bizflow:language-changed", () => setOrderEmployeeOption(
      employeeProfile.success ? employeeProfile.record : null,
      employeeProfile.success ? null : employeeProfileErrorMessage(employeeProfile.error),
    ));
    initializeDashboard();
    initializeCustomersModule();
    initializeProductsModule();
    initializeSuppliersModule();
    initializeOrdersModule();
    initializeSharedInteractions();
    console.info(`[${appConfig.applicationName}] User workspace initialized.`);

    if (dataReport.failures.length || dataReport.malformed.length) {
      console.warn("[BizFlow] Data initialization completed with warnings.", dataReport);
    }

    return { success: true, dataReport, error: null };
  } catch (error) {
    console.error(`[${appConfig.applicationName}] User initialization failed.`, error);
    return { success: false, error: "InitializationFailed" };
  }
}

function setOrderEmployeeOption(profile, message = null) {
  const select = document.getElementById("order-employee");
  if (!select) return;
  const option = document.createElement("option");
  if (profile) {
    option.value = profile.id;
    option.textContent = [profile.firstName, profile.lastName].filter(Boolean).join(" ") || profile.name || profile.id;
    option.selected = true;
    select.disabled = false;
  } else {
    option.value = "";
    option.textContent = message || "Profil employé indisponible";
    option.selected = true;
    select.disabled = true;
  }
  select.replaceChildren(option);
}
