import assert from "node:assert/strict";
import fs from "node:fs/promises";

const values = new Map();
const localStorage = {
  getItem(key) { return values.has(key) ? values.get(key) : null; },
  setItem(key, value) { values.set(key, String(value)); },
  removeItem(key) { values.delete(key); },
};
globalThis.localStorage = localStorage;
globalThis.CustomEvent = class CustomEvent { constructor(type) { this.type = type; } };
globalThis.window = { localStorage, addEventListener() {}, dispatchEvent() {} };

class FakeElement {
  constructor(tag = "div") {
    this.tagName = tag;
    this.children = [];
    this.textContent = "";
    this.hidden = false;
    this.dataset = {};
  }
  replaceChildren(...children) { this.children = children; }
  append(...children) { this.children.push(...children); }
}
const elements = new Map([
  ["employee-profile-status", new FakeElement("p")],
  ["employee-profile-fields", new FakeElement("dl")],
]);
globalThis.document = {
  getElementById(id) { return elements.get(id) ?? null; },
  createElement(tag) { return new FakeElement(tag); },
};

for (const path of ["../../../data/seed.js", "../../../shared/js/auth.js", "../../../shared/js/permissions.js", "../../../shared/js/storage.js"]) {
  const source = await fs.readFile(new URL(path, import.meta.url), "utf8");
  new Function("window", source)(window);
}
const storage = window.BF.storage;
const realAll = storage.all.bind(storage);
const allCalls = [];
storage.all = (entity) => { allCalls.push(entity); return realAll(entity); };
const employee = await import("../services/employee.service.js");
const data = await import("../services/data.service.js");
const profileModule = await import("../modules/employee-profile.js");
const orderModule = await import("../modules/orders.js");
const dashboardModule = await import("../services/dashboard.service.js");

function setSession(role, employeeId) {
  values.set("bizflow_session", JSON.stringify({
    username: role, role, name: role === "admin" ? "Administrateur" : "Utilisateur",
    loginAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 3600000).toISOString(),
    ...(employeeId ? { employeeId } : {}),
  }));
}
function deny(action) {
  assert.throws(action, (error) => error.code === "PERMISSION_DENIED");
}

setSession("admin");
const profileRecord = {
  id: "EMP-TEST-1", firstName: "Élodie", lastName: "Martin",
  position: "Conseillère commerciale", department: "Ventes",
  email: "elodie@example.ma", phone: "+212 600 00 00 00",
  address: "10 rue des Orangers", city: "Rabat",
  hireDate: "2024-02-12", status: "active", salary: 9800,
};
storage.replace("employees", [profileRecord, { id: "EMP-OTHER", firstName: "Autre", lastName: "Personne", email: "other@example.ma" }]);

setSession("user", "EMP-TEST-1");
const beforeOwnLookup = allCalls.length;
const ownProfile = employee.getOwnEmployeeProfile();
assert.equal(ownProfile.success, true, "User can retrieve their explicitly mapped own profile");
assert.equal(ownProfile.record.id, "EMP-TEST-1");
assert.equal(allCalls.length, beforeOwnLookup, "Own-profile lookup never reads any collection");
assert.deepEqual(allCalls.filter((entity) => entity === "employees"), [], "Profile path does not call storage.all('employees')");

const rendered = profileModule.initializeEmployeeProfile();
assert.equal(rendered.success, true);
const status = elements.get("employee-profile-status");
const fieldsNode = elements.get("employee-profile-fields");
assert.equal(fieldsNode.hidden, false);
const displayed = Object.fromEntries(Array.from({ length: fieldsNode.children.length / 2 }, (_, index) => [
  fieldsNode.children[index * 2].textContent,
  fieldsNode.children[index * 2 + 1].textContent,
]));
assert.equal(displayed["Identifiant employé"], "EMP-TEST-1");
assert.equal(displayed["Prénom"], "Élodie");
assert.equal(displayed["Nom"], "Martin");
assert.equal(displayed["Nom complet"], "Élodie Martin");
assert.equal(displayed["Poste"], "Conseillère commerciale");
assert.equal(displayed["Département"], "Ventes");
assert.equal(displayed["E-mail"], "elodie@example.ma");
assert.equal(displayed["Téléphone"], "+212 600 00 00 00");
assert.equal(displayed["Adresse"], "10 rue des Orangers");
assert.equal(displayed["Ville"], "Rabat");
assert.match(displayed["Date d’embauche"], /2024/);
assert.equal(displayed["Statut professionnel"], "Actif");
assert.equal(Object.keys(displayed).some((key) => /salaire/i.test(key)), false, "Sensitive salary is never displayed");
assert.equal(status.dataset.state, "ready");

const optionalFields = profileModule.employeeProfileFields({ id: "EMP-MINIMAL", firstName: "Sam" });
assert.deepEqual(optionalFields, [
  ["Identifiant employé", "EMP-MINIMAL"],
  ["Prénom", "Sam"],
  ["Nom complet", "Sam"],
]);

assert.equal(data.getAllRecords("employees").error, "PERMISSION_DENIED");
assert.equal(employee.getEmployeeListForUser().error, "PERMISSION_DENIED");
assert.equal(data.getRecordById("employees", "EMP-OTHER").error, "PERMISSION_DENIED");
assert.equal(storage.get("employees", "EMP-OTHER"), null);
assert.equal(storage.findByIdResult("employees", "EMP-OTHER").error, "PERMISSION_DENIED");
deny(() => storage.all("employees"));
deny(() => storage.insert("employees", { firstName: "Forbidden" }));
deny(() => storage.update("employees", "EMP-TEST-1", { phone: "forbidden" }));
deny(() => storage.remove("employees", "EMP-TEST-1"));
deny(() => storage.replace("employees", []));
deny(() => storage.reset());
deny(() => storage.transaction(() => {}));

setSession("user");
assert.equal(employee.getOwnEmployeeProfile().error, "EMPLOYEE_ID_UNAVAILABLE");
const unavailable = profileModule.initializeEmployeeProfile();
assert.equal(unavailable.error, "EMPLOYEE_ID_UNAVAILABLE");
assert.match(status.textContent, /pas associé à un profil employé vérifié/i);
assert.equal(fieldsNode.hidden, true);
assert.equal(fieldsNode.children.length, 0);

setSession("user", "EMP-NOT-FOUND");
const missing = profileModule.initializeEmployeeProfile();
assert.equal(missing.error, "EMPLOYEE_NOT_FOUND");
assert.match(status.textContent, /Aucun profil employé/i);

setSession("admin");
storage.replace("employees", [{ id: "EMP-DUP", firstName: "Un" }, { id: "EMP-DUP", firstName: "Deux" }]);
setSession("user", "EMP-DUP");
const ambiguous = profileModule.initializeEmployeeProfile();
assert.equal(ambiguous.error, "AMBIGUOUS_EMPLOYEE_ID");
assert.match(status.textContent, /Plusieurs profils/i);
assert.equal(fieldsNode.children.length, 0, "Ambiguous mapping never reveals either record");

setSession("admin");
assert.equal(employee.getOwnEmployeeProfile().error, "PERMISSION_DENIED");
storage.replace("employees", []);
const created = employee.createEmployee({
  firstName: "Admin", lastName: "Created", email: "admin-created@example.ma",
  salary: 5000, hireDate: "2025-01-01",
});
assert.equal(created.success, true, "Admin can create employees");
const updated = employee.updateEmployee(created.record.id, { ...created.record, phone: "+212 611 11 11 11" });
assert.equal(updated.success, true, "Admin can update employees");
assert.equal(employee.deleteEmployee(created.record.id).success, true, "Admin can delete employees");

const dashboard = dashboardModule.buildDashboardModel({ employees: [profileRecord] });
assert.equal(Object.hasOwn(dashboard, "employees"), false, "Dashboard model does not expose employee records");
const orderView = orderModule.normalizeOrder({ id: "ORD-1", employeeId: "EMP-OTHER" }, [], { role: "user", employeeId: "EMP-TEST-1" });
assert.equal(orderView.employeeName, "—", "Orders show no other employee's identity");
assert.equal(orderView.employeeId, "");

console.info("[BizFlow] Employee profile privacy, association errors, display and Admin CRUD tests passed.");
