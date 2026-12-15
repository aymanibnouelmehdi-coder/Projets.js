import fs from "node:fs/promises";

async function importSource(relativePath) {
  return import(new URL(relativePath, import.meta.url).href);
}

const storageMap = new Map();
globalThis.window = {
  localStorage: {
    getItem(key) {
      return storageMap.has(key) ? storageMap.get(key) : null;
    },
    setItem(key, value) {
      storageMap.set(key, String(value));
    },
    removeItem(key) {
      storageMap.delete(key);
    },
  },
};
globalThis.localStorage = globalThis.window.localStorage;

for (const path of ["../../../shared/js/auth.js", "../../../shared/js/permissions.js"]) {
  const source = await fs.readFile(new URL(path, import.meta.url), "utf8");
  new Function("window", source)(globalThis.window);
}

const auth = await importSource("../services/auth.service.js");
const permissions = await importSource("../services/permission.service.js");

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

storageMap.clear();
const now = Date.now();
storageMap.set("bizflow_session", JSON.stringify({
  username: "user",
  role: "user",
  name: "Utilisateur",
  loginAt: new Date(now).toISOString(),
  expiresAt: new Date(now + 8 * 60 * 60 * 1000).toISOString(),
}));

assert(auth.login("", "").success === false, "Empty login must fail");
assert(auth.login("wrong@app.com", "wrong").success === false, "Incorrect credentials must fail");

const userLogin = auth.login("user@app.com", "user123");
assert(userLogin.success, "User credentials must login");
assert(userLogin.session.role === "user", "User role must be identified");
assert(!Object.hasOwn(userLogin.session, "password"), "Session must not contain password");
assert(auth.hasValidSession(), "Session must be valid after login");

assert(permissions.canPerform("customers", "view"), "User can view customers");
assert(!permissions.canPerform("customers", "create"), "User cannot create customers");
assert(!permissions.canPerform("products", "edit"), "User cannot edit products");
assert(!permissions.canPerform("employees", "delete"), "User cannot delete employees");
assert(permissions.canPerform("orders", "create"), "User can create orders");
assert(!permissions.canPerform("orders", "edit"), "User cannot edit orders");
assert(!permissions.canPerform("orders", "delete"), "User cannot delete orders");
assert(!permissions.canPerform("employees", "view"), "User cannot read the employee collection");

window.BF.auth.login("admin", "admin123");
for (const entity of ["customers", "products", "suppliers", "orders", "employees"]) {
  for (const action of ["view", "create", "edit", "delete"]) {
    assert(permissions.canPerform(entity, action), `Admin must be able to ${action} ${entity}`);
  }
}

storageMap.set("unrelated-key", "preserve-me");
assert(auth.logout().success, "Logout must succeed");
assert(!auth.hasValidSession(), "Logout must remove valid session");
assert(storageMap.get("unrelated-key") === "preserve-me", "Logout must preserve unrelated storage");

storageMap.set("bizflow_session", "{malformed");
assert(auth.getCurrentSession() === null, "Malformed session must be rejected");
assert(storageMap.get("bizflow_session") === "{malformed", "Malformed session must be preserved for investigation");

const adminNow = Date.now();
storageMap.set("bizflow_session", JSON.stringify({
  username: "admin",
  role: "admin",
  name: "Administrateur",
  loginAt: new Date(adminNow).toISOString(),
  expiresAt: new Date(adminNow + 8 * 60 * 60 * 1000).toISOString(),
}));

const adminLogin = auth.login("admin@app.com", "admin123");
assert(adminLogin.success, "Admin demonstration credential must be recognized");
assert(adminLogin.session.role === "admin", "Admin role must be identified");

auth.logout();
console.info("[BizFlow] Authentication and permissions test suite passed.");
