import assert from "node:assert/strict";

// 1. Verify Node-safe import with zero DOM / window globals present.
assert.equal(typeof globalThis.document, "undefined", "document should not exist before import");
assert.equal(typeof globalThis.window, "undefined", "window should not exist before import");

const {
  normalizeOutcome,
  isFailedOutcome,
  createOutcomePill,
  buildPrintModel,
  printInspectionReport,
  buildWorkControlAlertData,
  openWorkControlAlertDialog,
  createInspectionActionBar,
} = await import("./inspection-actions.mjs");

// 2. Pure logic tests: normalizeOutcome & isFailedOutcome
assert.equal(normalizeOutcome("pass"), "Pass");
assert.equal(normalizeOutcome("  PASS  "), "Pass");
assert.equal(normalizeOutcome("Pass"), "Pass");
assert.equal(normalizeOutcome("fail"), "Fail");
assert.equal(normalizeOutcome(" FAIL "), "Fail");
assert.equal(normalizeOutcome("Fail"), "Fail");
assert.equal(normalizeOutcome("  Needs Review  "), "Needs Review");
assert.equal(normalizeOutcome(""), "");
assert.equal(normalizeOutcome(null), "");
assert.equal(normalizeOutcome(undefined), "");

assert.equal(isFailedOutcome("fail"), true);
assert.equal(isFailedOutcome(" FAIL "), true);
assert.equal(isFailedOutcome("Fail"), true);
assert.equal(isFailedOutcome("Pass"), false);
assert.equal(isFailedOutcome("pass"), false);
assert.equal(isFailedOutcome("Needs Review"), false);
assert.equal(isFailedOutcome(""), false);
assert.equal(isFailedOutcome(null), false);

// 3. Pure logic tests: buildPrintModel
const fullReport = {
  reportId: "RPT-2026-042",
  bmpName: "Commons Bioretention Cell",
  assetTag: "BMP-108",
  bmpType: "Bioretention",
  location: "Commons Circle North",
  inspector: "Alex Rivera",
  inspectionType: "Routine Quarterly",
  outcome: " fail ",
  submittedAt: "2026-12-06 14:30",
  reviewStatus: "Under Review",
  reviewedAt: "",
  resolvedAt: null,
  notes: "Inlet grate clogged with sediment and leaves.\nStanding water after 48 hours.",
  extraFields: [
    ["Drainage Area", "1.4 acres"],
    ["Empty Field", "   "],
    ["Photo Count", "2 attached"],
  ],
  source: "Field Inspection Form",
};

const printModel = buildPrintModel(fullReport);
assert.equal(printModel.title, "UMBC Stormwater BMP Inspection Report");
assert.equal(printModel.subtitle, "Commons Bioretention Cell (BMP-108)");
assert.equal(typeof printModel.generatedAt, "string");
assert.ok(printModel.generatedAt.length > 0);
assert.equal(printModel.outcomeLabel, "Fail");
assert.equal(printModel.isFail, true);
assert.equal(printModel.notes, fullReport.notes);
assert.deepEqual(printModel.extraFields, [
  ["Drainage Area", "1.4 acres"],
  ["Photo Count", "2 attached"],
]);
assert.ok(printModel.footer.includes("UMBC Stormwater GIS"));

const metaMap = new Map(printModel.metaRows);
assert.equal(metaMap.get("Report ID"), "RPT-2026-042");
assert.equal(metaMap.get("BMP Name"), "Commons Bioretention Cell");
assert.equal(metaMap.get("Asset Tag"), "BMP-108");
assert.equal(metaMap.get("Result"), "Fail");
assert.equal(metaMap.get("Review Status"), "Under Review");
assert.equal(metaMap.has("Reviewed"), false, "Empty optional reviewedAt should be omitted");
assert.equal(metaMap.has("Resolved"), false, "Null optional resolvedAt should be omitted");

const sparseModel = buildPrintModel({ outcome: "pass" });
assert.equal(sparseModel.outcomeLabel, "Pass");
assert.equal(sparseModel.isFail, false);
assert.equal(sparseModel.notes, "Not recorded");
assert.deepEqual(sparseModel.metaRows, [["Result", "Pass"]]);
assert.deepEqual(sparseModel.extraFields, []);

// 4. Pure logic tests: buildWorkControlAlertData
const alertData = buildWorkControlAlertData(fullReport);
assert.equal(alertData.recipient, "workcontrol@umbc.edu");
assert.equal(
  alertData.subject,
  "[Stormwater GIS] Failed BMP Inspection: Commons Bioretention Cell"
);
assert.equal(
  alertData.disclaimer,
  "Manual alert draft (partial BR-7 workaround): this app does not send automated emails. Review the summary, then open your email client or copy it into Work Control."
);
for (const expectedLine of [
  "BMP Name: Commons Bioretention Cell",
  "Asset Tag: BMP-108",
  "BMP Type: Bioretention",
  "Location: Commons Circle North",
  "Inspector: Alex Rivera",
  "Inspection Type: Routine Quarterly",
  "Result: Fail",
  "Submitted: 2026-12-06 14:30",
  "Report ID: RPT-2026-042",
  "Inlet grate clogged with sediment and leaves.",
  "manually drafted Work Control alert",
]) {
  assert.ok(
    alertData.body.includes(expectedLine),
    `body should include: ${expectedLine}`
  );
  assert.ok(
    alertData.summaryText.includes(expectedLine),
    `summaryText should include: ${expectedLine}`
  );
}
assert.ok(alertData.mailtoHref.startsWith("mailto:workcontrol@umbc.edu?"));
const mailtoUrl = new URL(alertData.mailtoHref);
assert.equal(mailtoUrl.searchParams.get("subject"), alertData.subject);
assert.equal(mailtoUrl.searchParams.get("body"), alertData.body);

const tagOnlyAlert = buildWorkControlAlertData({ assetTag: "BMP-999", outcome: "fail" });
assert.equal(tagOnlyAlert.subject, "[Stormwater GIS] Failed BMP Inspection: BMP-999");

// 5. Lightweight DOM harness for DOM interaction tests
class FakeClassList {
  constructor(el) {
    this.el = el;
    this.set = new Set();
  }
  syncFromString(str) {
    this.set = new Set(String(str || "").split(/\s+/).filter(Boolean));
  }
  add(...names) {
    for (const name of names) {
      if (name) this.set.add(name);
    }
    this.el._className = [...this.set].join(" ");
  }
  remove(...names) {
    for (const name of names) {
      this.set.delete(name);
    }
    this.el._className = [...this.set].join(" ");
  }
  contains(name) {
    return this.set.has(name);
  }
}

class FakeElement {
  constructor(tagName) {
    this.tagName = tagName.toUpperCase();
    this.id = "";
    this._className = "";
    this.classList = new FakeClassList(this);
    this.attributes = new Map();
    this.children = [];
    this.parentNode = null;
    this.textContent = "";
    this.value = "";
    this.readOnly = false;
    this.type = "";
    this.href = "";
    this.rows = 0;
    this.listeners = new Map();
    this.focused = false;
    this.selected = false;
    this._innerHTMLSet = false;
  }
  get className() {
    return this._className;
  }
  set className(val) {
    this._className = String(val || "");
    this.classList.syncFromString(this._className);
  }
  get innerHTML() {
    return "";
  }
  set innerHTML(_val) {
    this._innerHTMLSet = true;
    throw new Error("innerHTML must never be used in inspection-actions.mjs");
  }
  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }
  getAttribute(name) {
    return this.attributes.has(name) ? this.attributes.get(name) : null;
  }
  append(...nodes) {
    for (const node of nodes) {
      node.parentNode = this;
      this.children.push(node);
    }
  }
  removeChild(child) {
    const idx = this.children.indexOf(child);
    if (idx !== -1) {
      this.children.splice(idx, 1);
      child.parentNode = null;
    }
  }
  remove() {
    if (this.parentNode) {
      this.parentNode.removeChild(this);
    }
  }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) {
      this.listeners.set(type, []);
    }
    this.listeners.get(type).push(fn);
  }
  removeEventListener(type, fn) {
    const list = this.listeners.get(type);
    if (!list) return;
    const idx = list.indexOf(fn);
    if (idx !== -1) list.splice(idx, 1);
  }
  async dispatch(type, event = {}) {
    const list = [...(this.listeners.get(type) || [])];
    for (const fn of list) {
      await fn(event);
    }
  }
  focus() {
    this.focused = true;
  }
  select() {
    this.selected = true;
  }
}

function walk(root, predicate, acc = []) {
  for (const child of root.children) {
    if (predicate(child)) acc.push(child);
    walk(child, predicate, acc);
  }
  return acc;
}

function collectText(root) {
  let out = root.textContent || "";
  for (const child of root.children) {
    out += " " + collectText(child);
  }
  return out;
}

const body = new FakeElement("body");
const docListeners = new Map();
let execCommandResult = true;
let execCommandCalls = [];

globalThis.document = {
  body,
  createElement(tag) {
    return new FakeElement(tag);
  },
  getElementById(id) {
    return walk(body, (el) => el.id === id)[0] || null;
  },
  querySelector(selector) {
    if (selector.startsWith(".")) {
      const cls = selector.slice(1);
      return walk(body, (el) => el.classList.contains(cls))[0] || null;
    }
    if (selector.startsWith("#")) {
      const id = selector.slice(1);
      return walk(body, (el) => el.id === id)[0] || null;
    }
    return null;
  },
  addEventListener(type, fn) {
    if (!docListeners.has(type)) docListeners.set(type, []);
    docListeners.get(type).push(fn);
  },
  removeEventListener(type, fn) {
    const list = docListeners.get(type);
    if (!list) return;
    const idx = list.indexOf(fn);
    if (idx !== -1) list.splice(idx, 1);
  },
  dispatch(type, event = {}) {
    const list = [...(docListeners.get(type) || [])];
    for (const fn of list) fn(event);
  },
  execCommand(cmd) {
    execCommandCalls.push(cmd);
    return execCommandResult;
  },
};

const winListeners = new Map();
let printCallCount = 0;
globalThis.window = {
  print() {
    printCallCount += 1;
  },
  addEventListener(type, fn, opts = {}) {
    if (!winListeners.has(type)) winListeners.set(type, []);
    winListeners.get(type).push({ fn, once: Boolean(opts.once) });
  },
  removeEventListener(type, fn) {
    const list = winListeners.get(type);
    if (!list) return;
    const idx = list.findIndex((entry) => entry.fn === fn);
    if (idx !== -1) list.splice(idx, 1);
  },
  dispatch(type, event = {}) {
    const list = [...(winListeners.get(type) || [])];
    for (const entry of list) {
      if (entry.once) {
        this.removeEventListener(type, entry.fn);
      }
      entry.fn(event);
    }
  },
};

// 6. Test createOutcomePill
const passPill = createOutcomePill("pass");
assert.equal(passPill.tagName, "SPAN");
assert.equal(passPill.className, "outcome-pill outcome-pass");
assert.equal(passPill.textContent, "Pass");

const failPill = createOutcomePill("FAIL");
assert.equal(failPill.className, "outcome-pill outcome-fail");
assert.equal(failPill.textContent, "Fail");

const customPill = createOutcomePill("<img src=x onerror=alert(1)>");
assert.equal(customPill.className, "outcome-pill outcome-neutral");
assert.equal(customPill.textContent, "<img src=x onerror=alert(1)>");

const emptyPill = createOutcomePill("");
assert.equal(emptyPill.className, "outcome-pill outcome-neutral");
assert.equal(emptyPill.textContent, "Not recorded");

// 7. Test printInspectionReport mounting, content, replacement, and afterprint cleanup
const xssReport = {
  ...fullReport,
  bmpName: "North Basin <script>alert(1)</script>",
  notes: "<b>Clogged</b> inlet & standing water",
};

const sheet = printInspectionReport(xssReport);
assert.equal(printCallCount, 1);
assert.equal(sheet.tagName, "SECTION");
assert.equal(sheet.id, "stormwater-print-sheet");
assert.equal(sheet.className, "stormwater-print-sheet");
assert.equal(sheet.getAttribute("aria-label"), "Printable stormwater inspection report");
assert.equal(document.getElementById("stormwater-print-sheet"), sheet);
assert.equal(document.body.classList.contains("stormwater-print-active"), true);

const sheetText = collectText(sheet);
assert.ok(sheetText.includes("UMBC Stormwater GIS"));
assert.ok(sheetText.includes("RPT-2026-042"));
assert.ok(sheetText.includes("Generated:"));
assert.ok(sheetText.includes("North Basin <script>alert(1)</script>"));
assert.ok(sheetText.includes("<b>Clogged</b> inlet & standing water"));
assert.ok(sheetText.includes("Drainage Area"));
assert.ok(sheetText.includes("1.4 acres"));
assert.equal(
  walk(sheet, (el) => el.classList.contains("outcome-fail")).length,
  1,
  "Print sheet should contain the Fail outcome pill"
);

// Calling printInspectionReport again replaces the sheet cleanly without duplicates
const sheet2 = printInspectionReport({ ...fullReport, outcome: "Pass" });
assert.equal(printCallCount, 2);
assert.equal(
  walk(body, (el) => el.id === "stormwater-print-sheet").length,
  1,
  "Only one print sheet should be mounted at a time"
);
assert.equal(document.getElementById("stormwater-print-sheet"), sheet2);

// afterprint cleans up sheet and body class
window.dispatch("afterprint");
assert.equal(document.getElementById("stormwater-print-sheet"), null);
assert.equal(document.body.classList.contains("stormwater-print-active"), false);

// 8. Test openWorkControlAlertDialog (clipboard API, fallback copy, Escape, backdrop, focus return)
let copiedText = "";
Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: {
    clipboard: {
      async writeText(text) {
        copiedText = text;
      },
    },
  },
});

const triggerBtn = new FakeElement("button");
const backdrop = openWorkControlAlertDialog(fullReport, triggerBtn);
assert.equal(backdrop.className, "wc-alert-backdrop");

const dialog = walk(backdrop, (el) => el.classList.contains("wc-alert-dialog"))[0];
assert.ok(dialog);
assert.equal(dialog.getAttribute("role"), "dialog");
assert.equal(dialog.getAttribute("aria-modal"), "true");
const labelledBy = dialog.getAttribute("aria-labelledby");
assert.ok(labelledBy);
const headingEl = walk(dialog, (el) => el.id === labelledBy)[0];
assert.ok(headingEl);

const disclaimerEl = walk(dialog, (el) => el.classList.contains("wc-alert-disclaimer"))[0];
assert.equal(disclaimerEl.textContent, alertData.disclaimer);

const textareaEl = walk(dialog, (el) => el.tagName === "TEXTAREA")[0];
assert.equal(textareaEl.readOnly, true);
assert.equal(textareaEl.value, alertData.summaryText);

const mailtoEl = walk(dialog, (el) => el.tagName === "A")[0];
assert.equal(mailtoEl.className.includes("btn-primary"), true);
assert.equal(mailtoEl.href, alertData.mailtoHref);
assert.equal(mailtoEl.textContent, "Open email draft");

const copyBtn = walk(dialog, (el) => el.classList.contains("wc-alert-copy"))[0];
const statusEl = walk(dialog, (el) => el.classList.contains("wc-alert-status"))[0];
await copyBtn.dispatch("click");
assert.equal(copiedText, alertData.summaryText);
assert.match(statusEl.textContent, /copied to clipboard/i);

// Test fallback copy path when navigator.clipboard rejects
Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: {
    clipboard: {
      async writeText() {
        throw new Error("clipboard denied");
      },
    },
  },
});
execCommandCalls = [];
execCommandResult = true;
await copyBtn.dispatch("click");
assert.equal(textareaEl.selected, true);
assert.deepEqual(execCommandCalls, ["copy"]);
assert.match(statusEl.textContent, /copied to clipboard/i);

// Escape closes modal and returns focus to triggerEl
let prevented = false;
document.dispatch("keydown", {
  key: "Escape",
  preventDefault() {
    prevented = true;
  },
});
assert.equal(prevented, true);
assert.equal(document.querySelector(".wc-alert-backdrop"), null);
assert.equal(triggerBtn.focused, true);

// Backdrop click closes modal
const triggerBtn2 = new FakeElement("button");
const backdrop2 = openWorkControlAlertDialog(fullReport, triggerBtn2);
await backdrop2.dispatch("click", { target: backdrop2 });
assert.equal(document.querySelector(".wc-alert-backdrop"), null);
assert.equal(triggerBtn2.focused, true);

// Close button closes modal
const triggerBtn3 = new FakeElement("button");
const backdrop3 = openWorkControlAlertDialog(fullReport, triggerBtn3);
const closeBtn = walk(backdrop3, (el) => el.classList.contains("wc-alert-close"))[0];
await closeBtn.dispatch("click");
assert.equal(document.querySelector(".wc-alert-backdrop"), null);
assert.equal(triggerBtn3.focused, true);

// 9. Test createInspectionActionBar for Pass vs Fail reports
const passBar = createInspectionActionBar({ ...fullReport, outcome: "Pass" });
assert.equal(passBar.className, "inspection-report-actions");
assert.equal(passBar.children.length, 1);
assert.equal(passBar.children[0].className, "btn btn-muted btn-print-report");
assert.equal(passBar.children[0].textContent, "Download / Print PDF");

const failBar = createInspectionActionBar({ ...fullReport, outcome: "fail" });
assert.equal(failBar.className, "inspection-report-actions");
assert.equal(failBar.children.length, 2);
assert.equal(failBar.children[0].className, "btn btn-muted btn-print-report");
assert.equal(failBar.children[1].className, "btn btn-alert-draft");
assert.equal(failBar.children[1].textContent, "Draft Work Control Alert");

// Clicking buttons in action bar triggers print and Work Control modal
const beforePrints = printCallCount;
await failBar.children[0].dispatch("click");
assert.equal(printCallCount, beforePrints + 1);
window.dispatch("afterprint");
assert.equal(document.getElementById("stormwater-print-sheet"), null);

await failBar.children[1].dispatch("click");
assert.ok(document.querySelector(".wc-alert-backdrop"));
document.dispatch("keydown", { key: "Escape", preventDefault() {} });
assert.equal(document.querySelector(".wc-alert-backdrop"), null);
assert.equal(failBar.children[1].focused, true);

console.log(
  "PASS: inspection-actions Node-safe import, outcome pills, print sheet mount/cleanup, Work Control alert modal/mailto/disclaimer, and Pass vs Fail action bar"
);
