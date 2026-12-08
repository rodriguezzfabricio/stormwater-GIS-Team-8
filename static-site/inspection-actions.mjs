// Shared inspection report actions: Pass/Fail pills, printable PDF sheets,
// and manual Work Control alert drafts. Safe to import in Node without DOM.

const WORK_CONTROL_RECIPIENT = "workcontrol@umbc.edu";
const WORK_CONTROL_DISCLAIMER =
  "Manual alert draft (partial BR-7 workaround): this app does not send automated emails. Review the summary, then open your email client or copy it into Work Control.";
const PRINT_SHEET_ID = "stormwater-print-sheet";
const PRINT_ACTIVE_CLASS = "stormwater-print-active";
const DIALOG_BACKDROP_CLASS = "wc-alert-backdrop";
const PRINT_CLEANUP_FALLBACK_MS = 60000;
const MAX_MAILTO_LENGTH = 1800;

let activePrintCleanup = null;
let activeDialogClose = null;

function cleanText(value) {
  if (value === null || value === undefined) {
    return "";
  }
  return String(value).trim();
}

function normalizeExtraFields(extraFields) {
  if (!Array.isArray(extraFields)) {
    return [];
  }
  const normalized = [];
  for (const entry of extraFields) {
    if (!Array.isArray(entry) || entry.length < 2) {
      continue;
    }
    const label = cleanText(entry[0]);
    const value = cleanText(entry[1]);
    if (label && value) {
      normalized.push([label, value]);
    }
  }
  return normalized;
}

function formatGeneratedAt(date = new Date()) {
  try {
    return new Intl.DateTimeFormat("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

function getSafeReport(report) {
  return report && typeof report === "object" ? report : {};
}

export function normalizeOutcome(outcome) {
  const trimmed = cleanText(outcome);
  if (!trimmed) {
    return "";
  }
  if (/^pass$/i.test(trimmed)) {
    return "Pass";
  }
  if (/^fail$/i.test(trimmed)) {
    return "Fail";
  }
  return trimmed;
}

export function isFailedOutcome(outcome) {
  return normalizeOutcome(outcome) === "Fail";
}

export function createOutcomePill(outcome) {
  const normalized = normalizeOutcome(outcome);
  const pill = document.createElement("span");
  if (normalized === "Pass") {
    pill.className = "outcome-pill outcome-pass";
    pill.textContent = "Pass";
  } else if (normalized === "Fail") {
    pill.className = "outcome-pill outcome-fail";
    pill.textContent = "Fail";
  } else {
    pill.className = "outcome-pill outcome-neutral";
    pill.textContent = normalized || "Not recorded";
  }
  return pill;
}

export function buildPrintModel(report) {
  const data = getSafeReport(report);
  const normalized = normalizeOutcome(data.outcome);
  const outcomeLabel = normalized || "Not recorded";
  const isFail = normalized === "Fail";

  const bmpName = cleanText(data.bmpName);
  const assetTag = cleanText(data.assetTag);
  const reportId = cleanText(data.reportId);

  let subtitle = "Stormwater Facility Inspection";
  if (bmpName && assetTag && bmpName !== assetTag) {
    subtitle = `${bmpName} (${assetTag})`;
  } else if (bmpName) {
    subtitle = bmpName;
  } else if (assetTag) {
    subtitle = assetTag;
  } else if (reportId) {
    subtitle = `Inspection Report ${reportId}`;
  }

  const fieldRows = [
    ["Report ID", reportId],
    ["BMP Name", bmpName],
    ["Asset Tag", assetTag],
    ["BMP Type", cleanText(data.bmpType)],
    ["Location", cleanText(data.location)],
    ["Inspector", cleanText(data.inspector)],
    ["Inspection Type", cleanText(data.inspectionType)],
    ["Result", outcomeLabel],
    ["Submitted", cleanText(data.submittedAt)],
    ["Review Status", cleanText(data.reviewStatus)],
    ["Reviewed", cleanText(data.reviewedAt)],
    ["Resolved", cleanText(data.resolvedAt)],
    ["Source", cleanText(data.source)],
  ];

  const metaRows = fieldRows.filter(([, value]) => Boolean(value));
  const notes = cleanText(data.notes) || "Not recorded";
  const extraFields = normalizeExtraFields(data.extraFields);

  return {
    title: "UMBC Stormwater BMP Inspection Report",
    subtitle,
    generatedAt: formatGeneratedAt(new Date()),
    outcomeLabel,
    isFail,
    metaRows,
    notes,
    extraFields,
    footer:
      "Generated from UMBC Stormwater GIS. Save as PDF or print directly from your browser.",
  };
}

function createDefinitionGrid(rows) {
  const dl = document.createElement("dl");
  dl.className = "print-meta-grid";
  for (const [label, value] of rows) {
    const item = document.createElement("div");
    item.className = "print-meta-item";
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = value;
    item.append(dt, dd);
    dl.append(item);
  }
  return dl;
}

export function printInspectionReport(report) {
  if (typeof activePrintCleanup === "function") {
    activePrintCleanup();
  }

  const data = getSafeReport(report);
  const model = buildPrintModel(data);
  const existing = document.getElementById(PRINT_SHEET_ID);
  if (existing && typeof existing.remove === "function") {
    existing.remove();
  }

  const sheet = document.createElement("section");
  sheet.id = PRINT_SHEET_ID;
  sheet.className = "stormwater-print-sheet";
  sheet.setAttribute("aria-label", "Printable stormwater inspection report");

  const header = document.createElement("header");
  header.className = "print-header";

  const headerLeft = document.createElement("div");
  headerLeft.className = "print-header-main";

  const brand = document.createElement("p");
  brand.className = "print-brand";
  brand.textContent = "UMBC Stormwater GIS";

  const heading = document.createElement("h1");
  heading.className = "print-title";
  heading.textContent = model.title;

  const subtitle = document.createElement("p");
  subtitle.className = "print-subtitle";
  subtitle.textContent = model.subtitle;

  headerLeft.append(brand, heading, subtitle);

  const headerRight = document.createElement("div");
  headerRight.className = "print-header-meta";
  headerRight.append(createOutcomePill(data.outcome));

  const reportId = cleanText(data.reportId);
  if (reportId) {
    const idLine = document.createElement("p");
    idLine.className = "print-meta-line";
    idLine.textContent = `Report ID: ${reportId}`;
    headerRight.append(idLine);
  }

  const generatedLine = document.createElement("p");
  generatedLine.className = "print-meta-line";
  generatedLine.textContent = `Generated: ${model.generatedAt}`;
  headerRight.append(generatedLine);

  header.append(headerLeft, headerRight);
  sheet.append(header);

  const detailsSection = document.createElement("div");
  detailsSection.className = "print-section";
  const detailsHeading = document.createElement("h2");
  detailsHeading.textContent = "Inspection Details";
  detailsSection.append(detailsHeading, createDefinitionGrid(model.metaRows));
  sheet.append(detailsSection);

  const obsSection = document.createElement("div");
  obsSection.className = "print-section print-observations";
  const obsHeading = document.createElement("h2");
  obsHeading.textContent = "Observations and Notes";
  const obsBox = document.createElement("div");
  obsBox.className = "print-observations-box";
  obsBox.textContent = model.notes;
  obsSection.append(obsHeading, obsBox);
  sheet.append(obsSection);

  if (model.extraFields.length > 0) {
    const extraSection = document.createElement("div");
    extraSection.className = "print-section print-extra";
    const extraHeading = document.createElement("h2");
    extraHeading.textContent = "Additional Details";
    extraSection.append(extraHeading, createDefinitionGrid(model.extraFields));
    sheet.append(extraSection);
  }

  const footer = document.createElement("footer");
  footer.className = "print-footer";
  footer.textContent = model.footer;
  sheet.append(footer);

  document.body.append(sheet);
  document.body.classList.add(PRINT_ACTIVE_CLASS);

  let cleaned = false;
  let cleanupTimer = null;
  let printMedia = null;
  const onMediaChange = (event) => {
    if (event && !event.matches) {
      cleanup();
    }
  };

  const cleanup = () => {
    if (cleaned) {
      return;
    }
    cleaned = true;
    if (cleanupTimer !== null) {
      clearTimeout(cleanupTimer);
      cleanupTimer = null;
    }
    if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
      window.removeEventListener("afterprint", cleanup);
    }
    if (printMedia && typeof printMedia.removeEventListener === "function") {
      printMedia.removeEventListener("change", onMediaChange);
    }
    if (typeof sheet.remove === "function") {
      sheet.remove();
    } else if (sheet.parentNode && typeof sheet.parentNode.removeChild === "function") {
      sheet.parentNode.removeChild(sheet);
    }
    document.body.classList.remove(PRINT_ACTIVE_CLASS);
    if (activePrintCleanup === cleanup) {
      activePrintCleanup = null;
    }
  };

  activePrintCleanup = cleanup;

  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("afterprint", cleanup, { once: true });
  }
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    printMedia = window.matchMedia("print");
    if (printMedia && typeof printMedia.addEventListener === "function") {
      printMedia.addEventListener("change", onMediaChange);
    }
  }

  if (typeof window !== "undefined" && typeof window.print === "function") {
    window.print();
  }

  if (!cleaned) {
    cleanupTimer = setTimeout(cleanup, PRINT_CLEANUP_FALLBACK_MS);
    if (cleanupTimer && typeof cleanupTimer.unref === "function") {
      cleanupTimer.unref();
    }
  }

  return sheet;
}

export function buildWorkControlAlertData(report) {
  const data = getSafeReport(report);
  const bmpName = cleanText(data.bmpName);
  const assetTag = cleanText(data.assetTag);
  const bmpType = cleanText(data.bmpType);
  const location = cleanText(data.location);
  const inspector = cleanText(data.inspector);
  const inspectionType = cleanText(data.inspectionType);
  const submittedAt = cleanText(data.submittedAt);
  const reportId = cleanText(data.reportId);
  const notes = cleanText(data.notes) || "Not recorded";
  const outcomeLabel = normalizeOutcome(data.outcome) || "Fail";
  const extraFields = normalizeExtraFields(data.extraFields);

  const labelTarget = bmpName || assetTag || "Stormwater BMP";
  const recipient = WORK_CONTROL_RECIPIENT;
  const subject = `[Stormwater GIS] Failed BMP Inspection: ${labelTarget}`;

  const lines = [
    "UMBC Stormwater GIS - Failed BMP Inspection Alert",
    "",
    `BMP Name: ${bmpName || "Not recorded"}`,
    `Asset Tag: ${assetTag || "Not recorded"}`,
    `BMP Type: ${bmpType || "Not recorded"}`,
    `Location: ${location || "Not recorded"}`,
    `Inspector: ${inspector || "Not recorded"}`,
    `Inspection Type: ${inspectionType || "Not recorded"}`,
    `Result: ${outcomeLabel}`,
    `Submitted: ${submittedAt || "Not recorded"}`,
    `Report ID: ${reportId || "Not recorded"}`,
    "",
    "Observations and Notes:",
    notes,
  ];

  if (extraFields.length > 0) {
    lines.push("", "Additional Details:");
    for (const [label, value] of extraFields) {
      lines.push(`${label}: ${value}`);
    }
  }

  lines.push(
    "",
    "This is a manually drafted Work Control alert prepared in UMBC Stormwater GIS. This app does not send automated emails."
  );

  const body = lines.join("\n");
  const summaryText = `To: ${recipient}\nSubject: ${subject}\n\n${body}`;
  const mailtoPrefix = `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=`;
  let mailtoHref = `${mailtoPrefix}${encodeURIComponent(body)}`;
  if (mailtoHref.length > MAX_MAILTO_LENGTH) {
    const suffix = "\n\n[Truncated for email link. Copy the full alert summary from the Stormwater GIS dialog.]";
    const encodedSuffix = encodeURIComponent(suffix);
    const budget = Math.max(0, MAX_MAILTO_LENGTH - mailtoPrefix.length - encodedSuffix.length);
    let low = 0;
    let high = body.length;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (encodeURIComponent(body.slice(0, mid)).length <= budget) {
        low = mid;
      } else {
        high = mid - 1;
      }
    }
    mailtoHref = `${mailtoPrefix}${encodeURIComponent(body.slice(0, low))}${encodedSuffix}`;
  }

  return {
    recipient,
    subject,
    body,
    mailtoHref,
    summaryText,
    disclaimer: WORK_CONTROL_DISCLAIMER,
  };
}

export function openWorkControlAlertDialog(report, triggerEl) {
  if (activeDialogClose) {
    activeDialogClose();
  }
  const existing =
    typeof document.querySelector === "function"
      ? document.querySelector(`.${DIALOG_BACKDROP_CLASS}`)
      : null;
  if (existing && typeof existing.remove === "function") {
    existing.remove();
  }

  const alertData = buildWorkControlAlertData(report);
  const titleId = "wc-alert-dialog-title";

  const backdrop = document.createElement("div");
  backdrop.className = DIALOG_BACKDROP_CLASS;

  const dialog = document.createElement("div");
  dialog.className = "wc-alert-dialog";
  dialog.setAttribute("role", "dialog");
  dialog.setAttribute("aria-modal", "true");
  dialog.setAttribute("aria-labelledby", titleId);

  const header = document.createElement("div");
  header.className = "wc-alert-header";

  const title = document.createElement("h2");
  title.id = titleId;
  title.textContent = "Draft Work Control Alert";

  const recipientNote = document.createElement("p");
  recipientNote.className = "wc-alert-recipient";
  recipientNote.textContent = `Default recipient: ${alertData.recipient} (editable in your email client)`;

  header.append(title, recipientNote);

  const disclaimer = document.createElement("p");
  disclaimer.className = "wc-alert-disclaimer";
  disclaimer.textContent = alertData.disclaimer;

  const textarea = document.createElement("textarea");
  textarea.className = "wc-alert-textarea";
  textarea.readOnly = true;
  textarea.rows = 12;
  textarea.value = alertData.summaryText;
  textarea.setAttribute("aria-label", "Work Control alert summary");

  const status = document.createElement("p");
  status.className = "wc-alert-status";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");

  const actions = document.createElement("div");
  actions.className = "wc-alert-actions";

  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.className = "btn btn-muted wc-alert-copy";
  copyBtn.textContent = "Copy alert summary";

  const mailtoLink = document.createElement("a");
  mailtoLink.className = "btn btn-primary wc-alert-mailto";
  mailtoLink.href = alertData.mailtoHref;
  mailtoLink.textContent = "Open email draft";

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "btn btn-muted wc-alert-close";
  closeBtn.textContent = "Close";

  let closed = false;
  const closeDialog = () => {
    if (closed) {
      return;
    }
    closed = true;
    if (typeof document.removeEventListener === "function") {
      document.removeEventListener("keydown", onKeyDown);
    }
    if (typeof backdrop.remove === "function") {
      backdrop.remove();
    } else if (backdrop.parentNode && typeof backdrop.parentNode.removeChild === "function") {
      backdrop.parentNode.removeChild(backdrop);
    }
    if (activeDialogClose === closeDialog) {
      activeDialogClose = null;
    }
    if (triggerEl && typeof triggerEl.focus === "function") {
      triggerEl.focus();
    }
  };
  activeDialogClose = closeDialog;

  const onKeyDown = (event) => {
    if (event && event.key === "Escape") {
      if (typeof event.preventDefault === "function") {
        event.preventDefault();
      }
      closeDialog();
    }
  };

  copyBtn.addEventListener("click", async () => {
    try {
      if (
        typeof navigator !== "undefined" &&
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === "function"
      ) {
        await navigator.clipboard.writeText(alertData.summaryText);
        status.textContent = "Alert summary copied to clipboard.";
        return;
      }
    } catch {
      // Fall through to legacy textarea selection copy.
    }

    try {
      if (typeof textarea.focus === "function") {
        textarea.focus();
      }
      if (typeof textarea.select === "function") {
        textarea.select();
      }
      const ok =
        typeof document.execCommand === "function" && document.execCommand("copy");
      status.textContent = ok
        ? "Alert summary copied to clipboard."
        : "Automatic copy was blocked. Select the summary text and copy it manually.";
    } catch {
      status.textContent =
        "Automatic copy was blocked. Select the summary text and copy it manually.";
    }
  });

  closeBtn.addEventListener("click", closeDialog);
  backdrop.addEventListener("click", (event) => {
    if (event && event.target === backdrop) {
      closeDialog();
    }
  });

  if (typeof document.addEventListener === "function") {
    document.addEventListener("keydown", onKeyDown);
  }

  actions.append(copyBtn, mailtoLink, closeBtn);
  dialog.append(header, disclaimer, textarea, actions, status);
  backdrop.append(dialog);
  document.body.append(backdrop);

  if (typeof copyBtn.focus === "function") {
    copyBtn.focus();
  }

  return backdrop;
}

export function createInspectionActionBar(report, options = {}) {
  const bar = document.createElement("div");
  const extraClass = options && typeof options.className === "string" ? options.className.trim() : "";
  bar.className = extraClass
    ? `inspection-report-actions ${extraClass}`
    : "inspection-report-actions";

  const printBtn = document.createElement("button");
  printBtn.type = "button";
  printBtn.className = "btn btn-muted btn-print-report";
  printBtn.textContent = "Download / Print PDF";
  printBtn.addEventListener("click", () => {
    printInspectionReport(report);
  });
  bar.append(printBtn);

  if (isFailedOutcome(report?.outcome)) {
    const alertBtn = document.createElement("button");
    alertBtn.type = "button";
    alertBtn.className = "btn btn-alert-draft";
    alertBtn.textContent = "Draft Work Control Alert";
    alertBtn.addEventListener("click", () => {
      openWorkControlAlertDialog(report, alertBtn);
    });
    bar.append(alertBtn);
  }

  return bar;
}
