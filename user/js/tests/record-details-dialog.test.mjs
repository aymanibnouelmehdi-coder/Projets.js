import assert from "node:assert/strict";
import { showRecordDetails } from "../modules/record-details-dialog.js";

class Element {
  constructor(tag = "div") { this.tagName = tag; this.children = []; this.attributes = new Map(); this.textContent = ""; this.shown = false; }
  replaceChildren(...children) { this.children = [...children]; }
  append(...children) { this.children.push(...children); }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  showModal() { this.shown = true; }
}

const dialog = new Element("dialog");
const title = new Element("h2");
const body = new Element();
globalThis.document = {
  getElementById(id) { return ({ "record-details-dialog": dialog, "record-details-title": title, "record-details-body": body })[id] || null; },
  createElement(tag) { return new Element(tag); },
};

assert.equal(showRecordDetails({
  title: "Atlas SARL",
  fields: [["E-mail", "contact@example.test"], ["Adresse", '<img src=x onerror="bad">']],
}), true);
assert.equal(title.textContent, "Atlas SARL", "The modal title identifies the selected record");
assert.equal(dialog.shown, true, "The shared native dialog opens in modal mode");
assert.equal(body.children[0].tagName, "dl");
assert.equal(body.children[0].children[1].textContent, "contact@example.test");
assert.equal(body.children[0].children[3].textContent, '<img src=x onerror="bad">', "Dynamic values are rendered as text, not HTML");

showRecordDetails({ title: "Commande BF-1", fields: [["Total", "100,00 MAD"]], items: ["Produit — 2"] });
assert.equal(body.children[1].tagName, "h3");
assert.equal(body.children[2].tagName, "ul");
assert.equal(body.children[2].children[0].textContent, "Produit — 2");
assert.equal(showRecordDetails({ title: "Sans dialogue" }), true);

console.info("[BizFlow] Shared record details modal rendering and safe text handling passed.");
