// Review 13 test helper: load a calculator page in jsdom and drive it through its own form.
// The page is not patched; the only shims are browser APIs jsdom does not provide.
// Needs jsdom:  npm install --no-save jsdom
"use strict";
const fs = require("fs");
const path = require("path");

let JSDOM, VirtualConsole;
try { ({ JSDOM, VirtualConsole } = require("jsdom")); }
catch (e) { throw new Error("Review 13 tests need jsdom. Run: npm install --no-save jsdom"); }

const norm = s => String(s).replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();

function open(htmlPath) {
  const html = fs.readFileSync(htmlPath, "utf8");
  const errors = [];
  const vc = new VirtualConsole();
  vc.on("jsdomError", e => errors.push(String((e && e.stack) || e)));
  const dom = new JSDOM(html, {
    runScripts: "dangerously", pretendToBeVisual: true, virtualConsole: vc,
    url: "https://review13.invalid/" + path.basename(path.dirname(htmlPath)) + "/index.html",
    beforeParse(w) { w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; w.alert = () => {}; w.confirm = () => false; },
  });
  const { window } = dom, { document } = window;
  const api = {
    window, document, errors,
    el(id) { const e = document.getElementById(id); if (!e) throw new Error("no element #" + id); return e; },
    // set a field as a user would: value/checked, then bubbling input + change events
    set(id, value) {
      const e = api.el(id);
      if (e.type === "checkbox") e.checked = !!value; else e.value = String(value);
      if (e.tagName === "SELECT" && e.value !== String(value)) throw new Error(`select #${id} has no option "${value}"`);
      e.dispatchEvent(new window.Event("input", { bubbles: true }));
      e.dispatchEvent(new window.Event("change", { bubbles: true }));
    },
    setAll(o) { for (const [k, v] of Object.entries(o)) api.set(k, v); if (errors.length) throw new Error("page script error: " + errors[0]); },
    text(id) { return norm(api.el(id).textContent); },
    // rows of the first table that follows the heading whose text matches `re` inside #rootId
    rowsUnder(rootId, re) {
      const h = [...api.el(rootId).querySelectorAll("h2,h3,h4")].find(x => re.test(x.textContent));
      if (!h) throw new Error("no heading " + re);
      let n = h.nextElementSibling; while (n && n.tagName !== "TABLE") n = n.nextElementSibling;
      return [...n.querySelectorAll("tr")].map(tr => [...tr.children].map(td => norm(td.textContent)));
    },
    // verdict lines of the pergola / canopy reports: [{text, verdict}]
    checks(rootId) {
      return [...api.el(rootId).querySelectorAll(".check-line")].map(n => ({
        text: norm((n.querySelector(".formula") || n).textContent), verdict: norm((n.querySelector(".verdict") || { textContent: "" }).textContent) }));
    },
    close() { window.close(); },
  };
  // resolve after the page's own DOMContentLoaded handlers (first render) have run
  return new Promise(res => {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(() => res(api), 0));
    else setTimeout(() => res(api), 0);
  });
}

// |a - b| within tol (absolute)
function near(actual, expected, tol, label) {
  if (!(Math.abs(actual - expected) <= tol)) throw new Error(`${label || "value"}: got ${actual}, expected ${expected} +/- ${tol}`);
}

module.exports = { open, near, norm };
