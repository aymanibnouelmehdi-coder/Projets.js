export function addSafeListener(target, eventType, handler, options) {
  if (!target || typeof target.addEventListener !== "function") {
    return false;
  }

  if (typeof eventType !== "string" || typeof handler !== "function") {
    return false;
  }

  target.addEventListener(eventType, handler, options);
  return true;
}

export function delegateEvent(root, eventType, selector, handler) {
  if (!root || typeof root.addEventListener !== "function") {
    return false;
  }

  if (typeof eventType !== "string" || typeof selector !== "string" || typeof handler !== "function") {
    return false;
  }

  root.addEventListener(eventType, (event) => {
    const matchedElement = typeof Element !== "undefined" && event.target instanceof Element
      ? event.target.closest(selector)
      : null;

    if (!matchedElement || !root.contains(matchedElement)) {
      return;
    }

    handler(event, matchedElement);
  });

  return true;
}

export function debounce(callback, wait = 200) {
  if (typeof callback !== "function") {
    throw new TypeError("Debounce requires a callback function.");
  }

  if (!Number.isFinite(wait) || wait < 0) {
    throw new RangeError("Debounce wait must be a non-negative number.");
  }

  let timeoutId = null;

  return (...args) => {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }

    timeoutId = setTimeout(() => {
      timeoutId = null;
      callback(...args);
    }, wait);
  };
}

export function throttle(callback, wait = 200) {
  if (typeof callback !== "function") {
    throw new TypeError("Throttle requires a callback function.");
  }

  if (!Number.isFinite(wait) || wait < 0) {
    throw new RangeError("Throttle wait must be a non-negative number.");
  }

  let lastCallTime = 0;

  return (...args) => {
    const now = Date.now();
    if (now - lastCallTime < wait) {
      return;
    }

    lastCallTime = now;
    callback(...args);
  };
}
