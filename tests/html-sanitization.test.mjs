import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { JSDOM } from "jsdom";
import test from "node:test";
import { createHtmlSanitizer } from "../src/sanitize-html.js";

const coreSource = await readFile(new URL("../public/js/core.js", import.meta.url), "utf8");

test("HTML render helpers remove executable markup and preserve app attributes", () => {
  const dom = new JSDOM("");
  const { window } = dom;
  const browserWindow = { AKSanitize: createHtmlSanitizer(window) };
  vm.runInNewContext(coreSource, { window: browserWindow, fetch: window.fetch, URL });

  const root = window.document.createElement("div");
  const unsafeMarkup = '<img src="x" onerror="alert(1)"><script>alert(1)</script><button data-action="nav" style="color: red"><svg><path d="M1 1"></path></svg>Open</button>';
  browserWindow.AKCore.setHTML(root, unsafeMarkup);

  assert.equal(root.querySelector("script"), null);
  assert.equal(root.querySelector("img").hasAttribute("onerror"), false);
  assert.equal(root.querySelector("button").dataset.action, "nav");
  assert.equal(root.querySelector("button").style.color, "red");
  assert.ok(root.querySelector("svg path"));

  const appended = window.document.createElement("div");
  browserWindow.AKCore.appendHTML(appended, unsafeMarkup);
  assert.equal(appended.querySelector("script"), null);
  assert.equal(appended.querySelector("img").hasAttribute("onerror"), false);
  dom.window.close();
});
