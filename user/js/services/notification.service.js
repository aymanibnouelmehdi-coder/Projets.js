import { t } from "../i18n/i18n.js";

const containerId = "bizflow-notifications";

function getContainer() {
  if (typeof document === "undefined") {
    return null;
  }

  let container = document.getElementById(containerId);

  if (!container) {
    container = document.createElement("section");
    container.id = containerId;
    container.className = "notification-center";
    container.setAttribute("aria-label", t("Notifications BizFlow"));
    container.setAttribute("aria-live", "polite");
    container.setAttribute("aria-relevant", "additions");
    document.body.appendChild(container);
  }

  return container;
}

function dismissNotification(notificationElement) {
  if (!notificationElement) {
    return;
  }

  notificationElement.remove();
}

export function showNotification(message, type = "info", options = {}) {
  const container = getContainer();
  if (!container) {
    console.warn("[BizFlow] Notification service is unavailable outside a browser DOM.", message);
    return null;
  }

  const allowedTypes = new Set(["success", "error", "warning", "info"]);
  const notificationType = allowedTypes.has(type) ? type : "info";
  const notification = document.createElement("article");
  notification.className = `notification notification-${notificationType}`;
  notification.setAttribute("role", notificationType === "error" ? "alert" : "status");

  const text = document.createElement("p");
  text.className = "notification-message";
  const messageKey = String(message ?? "Notification BizFlow");
  text.dataset.i18nKey = messageKey;
  text.textContent = t(messageKey);

  const closeButton = document.createElement("button");
  closeButton.type = "button";
  closeButton.className = "notification-close";
  closeButton.textContent = t("Fermer");
  closeButton.setAttribute("aria-label", t("Fermer la notification"));
  closeButton.addEventListener("click", () => dismissNotification(notification), { once: true });

  notification.append(text, closeButton);
  container.appendChild(notification);

  const duration = typeof options.duration === "number"
    ? options.duration
    : 5000;

  if (duration > 0) {
    window.setTimeout(() => dismissNotification(notification), duration);
  }

  return notification;
}

export function showSuccess(message, options) {
  return showNotification(message, "success", options);
}

export function showError(message, options) {
  return showNotification(message, "error", options);
}

export function showWarning(message, options) {
  return showNotification(message, "warning", options);
}

export function showInformation(message, options) {
  return showNotification(message, "info", options);
}

export function dismissNotifications() {
  const container = getContainer();
  if (!container) {
    return;
  }

  container.replaceChildren();
}

export function refreshNotificationLanguage(container = document.getElementById(containerId)) {
  if (!container) return false;
  container.querySelectorAll(".notification-message[data-i18n-key]").forEach((node) => {
    node.textContent = t(node.dataset.i18nKey);
  });
  container.querySelectorAll(".notification-close").forEach((button) => {
    button.textContent = t("Fermer");
    button.setAttribute("aria-label", t("Fermer la notification"));
  });
  container.setAttribute("aria-label", t("Notifications BizFlow"));
  return true;
}

if (typeof window !== "undefined") {
  window.addEventListener("bizflow:language-changed", () => refreshNotificationLanguage());
}
