import { appConfig } from "../config/app.config.js";
import { initializeUserData } from "../services/data.service.js";
import { getCurrentSession, logout } from "../services/auth.service.js";

export async function initializeUserApp() {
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

  const profileNames = document.querySelectorAll(".user-profile-name, .navbar-profile-name");
  const profileRoles = document.querySelectorAll(".user-profile-role, .navbar-profile-role");
  profileNames.forEach((element) => {
    element.textContent = session.displayName;
  });
  profileRoles.forEach((element) => {
    element.textContent = "Utilisateur";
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
