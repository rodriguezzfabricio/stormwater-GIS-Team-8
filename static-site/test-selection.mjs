import assert from 'node:assert/strict';

class ClassList {
  constructor() { this.set = new Set(); }
  add(name) { this.set.add(name); }
  remove(name) { this.set.delete(name); }
  contains(name) { return this.set.has(name); }
  toggle(name, force) {
    const next = force === undefined ? !this.set.has(name) : Boolean(force);
    if (next) this.set.add(name);
    else this.set.delete(name);
    return next;
  }
}

class El {
  constructor(name = '') {
    this.name = name;
    this.hidden = false;
    this.textContent = '';
    this.children = [];
    this.disabled = true;
    this.readOnly = false;
    this.value = '';
    this.dataset = {};
    this.listeners = {};
    this.classList = new ClassList();
  }
  addEventListener(name, fn) {
    this.listeners[name] = fn;
  }
  removeEventListener(name, fn) {
    if (!fn || this.listeners[name] === fn) delete this.listeners[name];
  }
  append(...els) { this.children.push(...els); }
  add(option) { this.children.push(option); }
  replaceChildren(...els) { this.children = [...els]; }
  closest() { return null; }
  focus() {}
  scrollIntoView() {}
}

const ids = new Map();
const formEls = new Map();
const form = new El();
form.elements = {
  namedItem(name) {
    if (!formEls.has(name)) formEls.set(name, new El(name));
    return formEls.get(name);
  }
};

globalThis.document = {
  getElementById(id) {
    if (!ids.has(id)) ids.set(id, new El(id));
    return ids.get(id);
  },
  createElement() { return new El(); },
  querySelector() { return form; }
};
globalThis.Option = class Option {
  constructor(text, value) {
    this.text = text;
    this.value = value;
  }
};

const bmpFeatures = [
  { attributes: { BMP_NAME: 'South Lawn Swale', BMP_TAG: 'BMP-A4', BMP_TYPE: 'Swale', LOCATION: 'South lawn', OBJECTID: 4 } },
  { attributes: { BMP_NAME: 'Parking Lot Sand Filter', BMP_TAG: 'BMP-B9', BMP_TYPE: 'Sand Filter', LOCATION: 'Commons Parking Lot', OBJECTID: 9 } }
];
const bmp = {
  id: 'bmp',
  type: 'feature',
  title: 'Stormwater BMPs',
  fields: [
    { name: 'BMP_NAME', alias: 'BMP Name' },
    { name: 'BMP_TAG', alias: 'BMP Tag' },
    { name: 'BMP_TYPE', alias: 'BMP Type' },
    { name: 'LOCATION', alias: 'Location' },
    { name: 'OBJECTID', alias: 'ObjectID' }
  ],
  objectIdField: 'OBJECTID',
  queryFeatures: async (query = {}) => ({
    features: Array.isArray(query.objectIds)
      ? bmpFeatures.filter(f => query.objectIds.includes(f.attributes.OBJECTID))
      : bmpFeatures
  })
};
const other = { id: 'buildings', type: 'feature', title: 'Campus Buildings' };

let hits = [{ type: 'graphic', graphic: { layer: bmp, attributes: { OBJECTID: 4 } } }];
const map = new El();
map.map = { allLayers: { forEach(fn) { [bmp, other].forEach(fn); } } };
map.hitTest = async () => ({ results: hits });
map.fetchPopupFeatures = async () => (async function* () {})();

const { connectBmpSelection, connectInspectionBackend } = await import('./facility-ui.mjs');
document.getElementById('account-email').textContent = 'inspector@umbc.edu';
connectInspectionBackend({
  checkFeature: (graphic) => graphic ? { ok: true, key: `bmp|${graphic.attributes?.OBJECTID}` } : { ok: false, message: 'No BMP selected' },
  startInspection: () => ({ save: async () => ({ ok: true, recordId: 'rec-1', message: 'Saved.' }) }),
  myInspections: async () => ({
    ok: true,
    message: 'No inspections yet.',
    rows: [
      { recordId: 'rec-fail', savedAtText: '12/7/2026, 2:00 PM', inspectionType: 'Post-storm', outcome: 'fail', notes: 'Standing water', form: { verified_campus_location: 'South lawn inlet' } },
      { recordId: 'rec-pass', savedAtText: '12/6/2026, 9:00 AM', inspectionType: 'Routine', outcome: 'pass', notes: 'Clear', form: null }
    ]
  })
});
const dispose = connectBmpSelection(map);
// Allow async initializeDrainDropdown() to resolve.
await new Promise(resolve => setTimeout(resolve, 0));

const drainSelect = ids.get('bmp-drain-select');
const drainSearch = ids.get('bmp-drain-search');
const drainSearchCount = ids.get('bmp-drain-search-count');
const observationsCount = ids.get('observations-count');

assert.equal(drainSearch.disabled, false);
assert.equal(drainSelect.disabled, false);
assert.equal(drainSelect.children.length, 3); // placeholder + 2 BMPs
assert.equal(drainSearchCount.textContent, '2 BMPs');
assert.equal(observationsCount.textContent, '0 / 4000 characters');

async function click() {
  await map.listeners.arcgisViewClick({ detail: { screenPoint: { x: 0, y: 0 }, pointerType: 'mouse' } });
}

await click();
await new Promise(resolve => setTimeout(resolve, 0));
assert.equal(ids.get('facility-tag').textContent, 'BMP-A4');
assert.equal(formEls.get('asset_tag').value, 'BMP-A4');
assert.equal(formEls.get('bmp_type').value, 'Swale');
assert.equal(formEls.get('location').value, 'South lawn');
assert.equal(ids.get('facility-selected').hidden, false);
assert.equal(ids.get('facility-attributes').children.length, 5);
assert.equal(ids.get('start-inspection').disabled, false);
const swaleKey = drainSelect.value;
assert.ok(swaleKey, 'dropdown value should sync to clicked BMP');

// Past inspections render Pass/Fail pills and Print/PDF + Work Control Alert action bars.
const historyItems = ids.get('history-list').children;
assert.equal(historyItems.length, 2);
const failSummary = historyItems[0].children[0].children[0];
const failBody = historyItems[0].children[0].children[1];
const failPill = failSummary.children[1];
assert.equal(failPill.textContent, 'Fail');
assert.equal(failPill.className, 'outcome-pill outcome-fail');
const failBar = failBody.children.at(-1);
assert.equal(failBar.className, 'inspection-report-actions');
assert.equal(failBar.children.length, 2);
assert.equal(failBar.children[0].textContent, 'Download / Print PDF');
assert.equal(failBar.children[1].textContent, 'Draft Work Control Alert');

const passSummary = historyItems[1].children[0].children[0];
const passBody = historyItems[1].children[0].children[1];
const passPill = passSummary.children[1];
assert.equal(passPill.textContent, 'Pass');
assert.equal(passPill.className, 'outcome-pill outcome-pass');
const passBar = passBody.children.at(-1);
assert.equal(passBar.children.length, 1);
assert.equal(passBar.children[0].textContent, 'Download / Print PDF');

// Live BMP search filter narrows options and keeps matching selection synced.
drainSearch.value = 'swale';
drainSearch.listeners.input();
assert.equal(drainSelect.children.length, 2);
assert.equal(drainSelect.children[1].text, 'South Lawn Swale');
assert.equal(drainSelect.value, swaleKey);
assert.equal(drainSearchCount.textContent, '1 of 2 BMPs');

// Multi-token search matches across name, type, and location fields.
drainSearch.value = 'sand parking';
drainSearch.listeners.input();
assert.equal(drainSelect.children.length, 2);
assert.equal(drainSelect.children[1].text, 'Parking Lot Sand Filter');
assert.equal(drainSearchCount.textContent, '1 of 2 BMPs');

// Zero matches renders clear empty placeholder.
drainSearch.value = 'no-such-bmp-xyz';
drainSearch.listeners.input();
assert.equal(drainSelect.children.length, 1);
assert.equal(drainSelect.children[0].text, 'No matching BMPs');
assert.equal(drainSearchCount.textContent, '0 of 2 BMPs');

// Clicking a map marker hidden by an active search clears the filter and syncs the dropdown.
await click();
assert.equal(drainSearch.value, '');
assert.equal(drainSelect.children.length, 3);
assert.equal(drainSelect.value, swaleKey);
assert.equal(drainSearchCount.textContent, '2 BMPs');

// Observations character counter updates on input (normal, warn, limit) and resets on form reset.
const observations = form.elements.namedItem('observations');
observations.value = 'Needs cleaning';
observations.listeners.input();
assert.equal(observationsCount.textContent, '14 / 4000 characters');
assert.equal(observationsCount.classList.contains('char-count-warn'), false);
assert.equal(observationsCount.classList.contains('char-count-limit'), false);

observations.value = 'a'.repeat(3600);
observations.listeners.input();
assert.equal(observationsCount.textContent, '3600 / 4000 characters');
assert.equal(observationsCount.classList.contains('char-count-warn'), true);
assert.equal(observationsCount.classList.contains('char-count-limit'), false);

observations.value = 'a'.repeat(4000);
observations.listeners.input();
assert.equal(observationsCount.textContent, '4000 / 4000 characters');
assert.equal(observationsCount.classList.contains('char-count-warn'), true);
assert.equal(observationsCount.classList.contains('char-count-limit'), true);

form.listeners.reset({ preventDefault() {} });
assert.equal(formEls.get('observations').value, '');
assert.equal(observationsCount.textContent, '0 / 4000 characters');
assert.equal(observationsCount.classList.contains('char-count-warn'), false);
assert.equal(observationsCount.classList.contains('char-count-limit'), false);
assert.equal(formEls.get('asset_tag').value, 'BMP-A4');

// Non-BMP feature clicks keep the selected facility intact and report the message.
hits = [{ type: 'graphic', graphic: { layer: other, attributes: { BUILDING_NAME: 'Admin Hall' } } }];
await click();
assert.equal(formEls.get('asset_tag').value, 'BMP-A4');
assert.match(ids.get('selection-message').textContent, /No BMP feature/i);

dispose();
assert.equal(drainSearch.listeners.input, undefined);

console.log('PASS: simulated map clicks, live BMP search filter, observations counter, form prefill, safe clear, non-BMP rejection');
