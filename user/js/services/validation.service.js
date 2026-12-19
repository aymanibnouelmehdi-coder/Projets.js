function validationResult(valid, message = "", code = "VALID") {
  return { valid, message, code };
}

export function validateRequired(value, fieldName = "Ce champ") {
  const isEmpty = typeof value === "string"
    ? value.trim().length === 0
    : value === null || value === undefined;

  return isEmpty
    ? validationResult(false, `${fieldName} est requis.`, "REQUIRED")
    : validationResult(true);
}

export function validateEmail(value) {
  if (typeof value !== "string" || value.trim().length === 0) {
    return validationResult(false, "Veuillez saisir une adresse e-mail.", "REQUIRED_EMAIL");
  }

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailPattern.test(value.trim())
    ? validationResult(true)
    : validationResult(false, "Adresse e-mail invalide.", "INVALID_EMAIL");
}

export function validatePhone(value) {
  if (typeof value !== "string" || value.trim().length === 0) {
    return validationResult(false, "Veuillez saisir un numéro de téléphone.", "REQUIRED_PHONE");
  }

  const phonePattern = /^\+?[0-9][0-9\s().-]{6,18}$/;
  return phonePattern.test(value.trim())
    ? validationResult(true)
    : validationResult(false, "Numéro de téléphone invalide.", "INVALID_PHONE");
}

export function validatePositiveNumber(value) {
  const number = Number(value);
  if (value === "" || value === null || value === undefined || !Number.isFinite(number)) {
    return validationResult(false, "Veuillez saisir un nombre valide.", "INVALID_NUMBER");
  }

  return number > 0
    ? validationResult(true)
    : validationResult(false, "La valeur doit être supérieure à zéro.", "NOT_POSITIVE");
}

export function validateNonNegativeNumber(value) {
  const number = Number(value);
  if (value === "" || value === null || value === undefined || !Number.isFinite(number)) {
    return validationResult(false, "Veuillez saisir un nombre valide.", "INVALID_NUMBER");
  }

  return number >= 0
    ? validationResult(true)
    : validationResult(false, "La valeur ne peut pas être négative.", "NEGATIVE_NUMBER");
}

export function validatePositiveInteger(value) {
  const number = Number(value);
  if (!Number.isInteger(number)) {
    return validationResult(false, "Veuillez saisir un nombre entier.", "NOT_INTEGER");
  }

  return number > 0
    ? validationResult(true)
    : validationResult(false, "La valeur doit être un entier supérieur à zéro.", "NOT_POSITIVE_INTEGER");
}

export function validateUniqueValue(dataset, fieldName, value, excludedId = null, normalize = false) {
  if (!Array.isArray(dataset)) {
    return validationResult(false, "La liste de données est invalide.", "INVALID_DATASET");
  }

  const normalizedValue = normalize && typeof value === "string"
    ? value.trim().toLowerCase()
    : value;

  const duplicate = dataset.some((record) => {
    if (!record || typeof record !== "object") {
      return false;
    }

    if (excludedId !== null && record.id === excludedId) {
      return false;
    }

    const recordValue = normalize && typeof record[fieldName] === "string"
      ? record[fieldName].trim().toLowerCase()
      : record[fieldName];

    return recordValue === normalizedValue;
  });

  return duplicate
    ? validationResult(false, "Cette valeur existe déjà.", "NOT_UNIQUE")
    : validationResult(true);
}

export function validateStringLength(value, minimum = 0, maximum = Infinity) {
  if (typeof value !== "string") {
    return validationResult(false, "La valeur doit être du texte.", "INVALID_STRING");
  }

  const length = value.trim().length;
  if (length < minimum) {
    return validationResult(false, `Saisissez au moins ${minimum} caractères.`, "TOO_SHORT");
  }

  if (length > maximum) {
    return validationResult(false, `Saisissez au maximum ${maximum} caractères.`, "TOO_LONG");
  }

  return validationResult(true);
}

export function validateDate(value) {
  if (typeof value !== "string" || value.trim().length === 0) {
    return validationResult(false, "Veuillez saisir une date.", "REQUIRED_DATE");
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return validationResult(false, "Date invalide.", "INVALID_DATE");
  }

  return validationResult(true);
}
