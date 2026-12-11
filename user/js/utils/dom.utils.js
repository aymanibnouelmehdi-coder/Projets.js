export function selectOne(selector, root = null) {
  const activeRoot = root ?? (typeof document !== "undefined" ? document : null);

  if (typeof selector !== "string" || !activeRoot || typeof activeRoot.querySelector !== "function") {
    return null;
  }

  return activeRoot.querySelector(selector);
}

export function selectAll(selector, root = null) {
  const activeRoot = root ?? (typeof document !== "undefined" ? document : null);

  if (typeof selector !== "string" || !activeRoot || typeof activeRoot.querySelectorAll !== "function") {
    return [];
  }

  return Array.from(activeRoot.querySelectorAll(selector));
}

export function createElement(tagName, options = {}) {
  if (typeof document === "undefined" || typeof tagName !== "string" || tagName.trim() === "") {
    return null;
  }

  const element = document.createElement(tagName);

  if (typeof options.text === "string") {
    element.textContent = options.text;
  }

  if (typeof options.className === "string") {
    element.className = options.className;
  }

  if (options.attributes && typeof options.attributes === "object") {
    for (const [name, value] of Object.entries(options.attributes)) {
      if (value !== null && value !== undefined) {
        element.setAttribute(name, String(value));
      }
    }
  }

  return element;
}

export function updateTextContent(element, text) {
  if (!element) {
    return false;
  }

  element.textContent = text === null || text === undefined ? "" : String(text);
  return true;
}

export function showElement(element) {
  if (!element) {
    return false;
  }

  element.hidden = false;
  return true;
}

export function hideElement(element) {
  if (!element) {
    return false;
  }

  element.hidden = true;
  return true;
}

export function elementExists(element) {
  return Boolean(element);
}
