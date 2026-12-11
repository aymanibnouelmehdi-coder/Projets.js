export function formatCurrencyMAD(value, locale = "fr-MA") {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return "—";
  }

  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "MAD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(number);
}

export function formatDate(value, locale = "fr-MA", options = {}) {
  if (value === null || value === undefined || value === "") {
    return "—";
  }

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  const dateOptions = {
    year: "numeric",
    month: "short",
    day: "numeric",
    ...options,
  };

  return new Intl.DateTimeFormat(locale, dateOptions).format(date);
}

export function formatNumber(value, locale = "fr-MA", options = {}) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return "—";
  }

  return new Intl.NumberFormat(locale, options).format(number);
}

export function formatTextFallback(value, fallback = "—") {
  if (value === null || value === undefined) {
    return fallback;
  }

  if (typeof value === "string" && value.trim().length === 0) {
    return fallback;
  }

  return String(value);
}
