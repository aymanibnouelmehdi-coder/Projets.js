import fs from "node:fs/promises";

async function importSource(relativePath) {
  const source = await fs.readFile(new URL(relativePath, import.meta.url), "utf8");
  return import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

const validation = await importSource("../services/validation.service.js");
const format = await importSource("../services/format.service.js");
const eventUtils = await importSource("../utils/event.utils.js");

assert(validation.validateRequired("  ").valid === false, "Required validation should reject whitespace");
assert(validation.validateRequired("BizFlow").valid === true, "Required validation should accept text");
assert(validation.validateEmail("test@example.ma").valid === true, "Email validation should accept valid email");
assert(validation.validateEmail("invalid-email").valid === false, "Email validation should reject invalid email");
assert(validation.validatePhone("+212 600 10 20 30").valid === true, "Phone validation should accept valid phone");
assert(validation.validatePositiveNumber(12).valid === true, "Positive number should be valid");
assert(validation.validatePositiveNumber(0).valid === false, "Zero should not be positive");
assert(validation.validateNonNegativeNumber(0).valid === true, "Zero should be non-negative");
assert(validation.validatePositiveInteger(3).valid === true, "Positive integer should be valid");
assert(validation.validatePositiveInteger(2.5).valid === false, "Fraction should not be integer");
assert(validation.validateUniqueValue([{ id: "1", email: "a@example.ma" }], "email", "a@example.ma").valid === false, "Unique value should detect duplicate");
assert(validation.validateStringLength("BizFlow", 2, 10).valid === true, "String length should accept valid text");
assert(validation.validateDate("2026-08-05").valid === true, "Date validation should accept valid date");

const mad = format.formatCurrencyMAD(7999, "fr-MA");
assert(mad.includes("7"), "MAD currency formatting should contain the amount");
assert(format.formatTextFallback("", "—") === "—", "Text fallback should replace blank text");
assert(format.formatNumber(1250, "fr-MA") !== "—", "Number formatting should return a value");
assert(format.formatDate("2026-08-05", "fr-MA") !== "—", "Date formatting should return a value");

await new Promise((resolve) => {
  let calls = 0;
  const debounced = eventUtils.debounce(() => {
    calls += 1;
  }, 10);

  debounced();
  debounced();

  setTimeout(() => {
    assert(calls === 1, "Debounce should execute once after the delay");
    resolve();
  }, 30);
});

let throttleCalls = 0;
const throttled = eventUtils.throttle(() => {
  throttleCalls += 1;
}, 100);
throttled();
throttled();
assert(throttleCalls === 1, "Throttle should execute only once within its wait window");

assert(
  validation.validateUniqueValue(
    [{ id: "1", sku: "TEC-001" }],
    "sku",
    "tec-001",
    null,
    false,
  ).valid === true,
  "SKU uniqueness must remain case-sensitive",
);

assert(
  validation.validateUniqueValue(
    [{ id: "1", email: "ayman@example.com" }, { id: "2", email: "sara@example.com" }],
    "email",
    "AYMAN@EXAMPLE.COM",
    null,
    true,
  ).valid === false,
  "Email uniqueness should reject addresses differing only by casing",
);

assert(
  validation.validateUniqueValue(
    [{ id: "1", email: "ayman@example.com" }, { id: "2", email: "sara@example.com" }],
    "email",
    "other@example.com",
    null,
    true,
  ).valid === true,
  "Unrelated email addresses should remain unique",
);

console.info("[BizFlow] Shared services test suite passed.");
