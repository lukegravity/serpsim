import { COUNTRIES, LANGUAGES } from './js/countries.js';
import * as storage from './js/storage.js';

const $ = (sel) => document.querySelector(sel);
const domainRows = $('#domain-rows');
const statusEl = $('#status');

let highlightDomains = [];

async function init() {
  await storage.init();
  highlightDomains = await storage.getHighlightDomains();
  renderDomains();

  const defaults = await storage.getDefaults();
  populateSelect($('#default-country'), COUNTRIES.map(c => ({ value: c.code, label: c.label })), defaults.country);
  populateSelect($('#default-language'), LANGUAGES.map(l => ({ value: l.code, label: l.label })), defaults.language);

  // Sidebar settings
  const sortOrder = await storage.getSortOrder();
  $('#sort-order').value = sortOrder;
  const accordionsCollapsed = await storage.getAccordionsCollapsed();
  $('#accordion-default').value = accordionsCollapsed ? 'collapsed' : 'expanded';

  $('#btn-add-domain').addEventListener('click', addDomain);
  $('#btn-save-defaults').addEventListener('click', saveDefaults);
  $('#btn-save-sidebar').addEventListener('click', saveSidebar);
  $('#btn-export').addEventListener('click', exportJson);
  $('#btn-import').addEventListener('click', () => $('#file-import').click());
  $('#file-import').addEventListener('change', importJson);
}

function populateSelect(el, options, selected) {
  el.innerHTML = options.map(o =>
    `<option value="${o.value}" ${o.value === selected ? 'selected' : ''}>${o.label}</option>`
  ).join('');
}

// --- Highlight domains ---

function renderDomains() {
  domainRows.innerHTML = highlightDomains.map((d, i) => `
    <tr data-index="${i}">
      <td><input type="text" class="d-domain" value="${escapeAttr(d.domain)}"></td>
      <td><input type="text" class="d-label" value="${escapeAttr(d.label)}"></td>
      <td><input type="color" class="d-color" value="${d.color}"></td>
      <td><button class="danger d-delete">Remove</button></td>
    </tr>
  `).join('');

  domainRows.querySelectorAll('tr').forEach(row => {
    const i = parseInt(row.dataset.index);
    row.querySelector('.d-domain').addEventListener('change', (e) => updateDomain(i, 'domain', e.target.value));
    row.querySelector('.d-label').addEventListener('change', (e) => updateDomain(i, 'label', e.target.value));
    row.querySelector('.d-color').addEventListener('change', (e) => updateDomain(i, 'color', e.target.value));
    row.querySelector('.d-delete').addEventListener('click', () => removeDomain(i));
  });
}

async function updateDomain(index, field, value) {
  highlightDomains[index][field] = value;
  await storage.setHighlightDomains(highlightDomains);
  showStatus('Saved');
}

async function addDomain() {
  highlightDomains.push({ domain: '', label: '', color: '#22c55e' });
  await storage.setHighlightDomains(highlightDomains);
  renderDomains();
  // Focus the new domain input
  const lastRow = domainRows.querySelector('tr:last-child .d-domain');
  if (lastRow) lastRow.focus();
}

async function removeDomain(index) {
  highlightDomains.splice(index, 1);
  await storage.setHighlightDomains(highlightDomains);
  renderDomains();
  showStatus('Removed');
}

// --- Defaults ---

async function saveDefaults() {
  await storage.setDefaults({
    country: $('#default-country').value,
    language: $('#default-language').value,
  });
  showStatus('Defaults saved');
}

// --- Sidebar settings ---

async function saveSidebar() {
  await storage.setSortOrder($('#sort-order').value);
  await storage.setAccordionsCollapsed($('#accordion-default').value === 'collapsed');
  // Reset persisted collapsed regions when changing default
  await storage.setCollapsedRegions([]);
  showStatus('Sidebar settings saved');
}

// --- Export / Import ---

async function exportJson() {
  const searches = await storage.getSavedSearches();
  const domains = await storage.getHighlightDomains();
  const defaults = await storage.getDefaults();

  const data = { savedSearches: searches, highlightDomains: domains, defaults };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = `serp-sim-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showStatus('Exported');
}

async function importJson(e) {
  const file = e.target.files[0];
  if (!file) return;

  const text = await file.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    showStatus('Invalid JSON file');
    return;
  }

  if (data.savedSearches) {
    await storage.setSavedSearches(data.savedSearches);
  }
  if (data.highlightDomains) {
    highlightDomains = data.highlightDomains;
    await storage.setHighlightDomains(highlightDomains);
    renderDomains();
  }
  if (data.defaults) {
    await storage.setDefaults(data.defaults);
    populateSelect($('#default-country'), COUNTRIES.map(c => ({ value: c.code, label: c.label })), data.defaults.country);
    populateSelect($('#default-language'), LANGUAGES.map(l => ({ value: l.code, label: l.label })), data.defaults.language);
  }

  e.target.value = '';
  showStatus('Imported successfully');
}

// --- Status toast ---

function showStatus(msg) {
  statusEl.textContent = msg;
  statusEl.classList.remove('hidden');
  setTimeout(() => statusEl.classList.add('hidden'), 2000);
}

function escapeAttr(str) {
  return str.replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

init();
