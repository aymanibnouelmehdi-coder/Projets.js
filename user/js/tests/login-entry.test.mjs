import assert from "node:assert/strict";
import fs from "node:fs/promises";
import vm from "node:vm";

const html = await fs.readFile(new URL("../../../index.html", import.meta.url), "utf8");
assert.match(html, /bootstrap@5\.3\.3\/dist\/css\/bootstrap\.min\.css/);
for (const adminDesignClass of [
  "auth-page", "card auth-card p-4 p-md-5", "d-flex align-items-center gap-3 mb-4",
  "brand-logo", "fs-4 fw-bold", "h5 fw-bold mb-1", "d-grid gap-3",
]) assert.ok(html.includes(`class="${adminDesignClass}"`), `User login retains Admin design class: ${adminDesignClass}`);
assert.match(html, /shared\/css\/layout\.css/);
assert.match(html, /shared\/css\/components\.css/);
assert.match(html, /BF\.auth\.login\(form\.username\.value, form\.password\.value\)/);
assert.match(html, /location\.href = BF\.auth\.home\(session\.role\)/);
assert.match(html, /User : <code>user<\/code> \/ <code>user123<\/code>/);

const inlineScript = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)?.[1];
assert.ok(inlineScript, "The existing User login controller remains embedded on the page");

function launchLogin(username, password) {
  const values = new Map();
  const storage = {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
  };
  const elements = {
    logo: { innerHTML: "" },
    error: { textContent: "", hidden: true },
    "login-form": { addEventListener(_type, callback) { this.submit = callback; } },
  };
  elements["login-form"].username = { value: username };
  elements["login-form"].password = { value: password };
  const location = { search: "", href: "" };
  const context = vm.createContext({
    window: {}, localStorage: storage, location, URLSearchParams, console,
    document: { getElementById(id) { return elements[id]; } },
  });
  context.window.location = location;
  const utils = fs.readFile(new URL("../../../shared/js/utils.js", import.meta.url), "utf8");
  const auth = fs.readFile(new URL("../../../shared/js/auth.js", import.meta.url), "utf8");
  return Promise.all([utils, auth]).then(([utilsSource, authSource]) => {
    vm.runInContext(utilsSource, context);
    vm.runInContext(authSource, context);
    context.BF = context.window.BF;
    vm.runInContext(inlineScript, context);
    elements["login-form"].submit({ preventDefault() {}, currentTarget: elements["login-form"] });
    return { location, elements, values };
  });
}

const valid = await launchLogin("user", "user123");
assert.equal(valid.location.href, "user/user.html", "Valid User credentials redirect to the User workspace");
assert.equal(JSON.parse(valid.values.get("bizflow_session")).role, "user", "The common auth code persists the User session");
const invalid = await launchLogin("user", "wrong");
assert.equal(invalid.location.href, "", "Invalid credentials do not redirect");
assert.equal(invalid.elements.error.hidden, false);
assert.equal(invalid.elements.error.textContent, "Identifiant ou mot de passe incorrect.");
assert.equal(invalid.values.has("bizflow_session"), false);

console.info("[BizFlow] User login design signatures, successful User redirect/session, and invalid credentials passed.");
