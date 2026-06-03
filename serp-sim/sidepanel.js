import { COUNTRIES, LANGUAGES } from './js/countries.js';
import { buildSearchUrl } from './js/url-builder.js';
import * as storage from './js/storage.js';
import { uuid } from './js/utils.js';

const $ = (sel) => document.querySelector(sel);
const queryInput = $('#query');
const countrySelect = $('#country');
const langSelect = $('#language');
const searchList = $('#search-list');
const labelRow = $('#label-row');
const labelInput = $('#label-input');
const highlightsEl = $('#highlights');

let searches = [];

// ─── Init ───────────────────────────────────────────────────────────
async function init() {
  await storage.init();
  const defaults = await storage.getDefaults();

  populateCountries(defaults.country);
  populateLanguages(defaults.language);
  countrySelect.addEventListener('change', onCountryChange);

  searches = await storage.getSavedSearches();
  renderSearches();

  // Try to detect current tab's query
  chrome.runtime.sendMessage({ type: 'get-tab-url' }, (resp) => {
    if (resp?.url) syncFromUrl(resp.url);
  });

  // Listen for tab navigations to update the query field + highlights
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg.type === 'tab-navigated') {
      syncFromUrl(msg.url);
      requestHighlights();
    }
  });

  // Also listen for tab activation changes
  chrome.tabs.onActivated?.addListener(() => {
    chrome.runtime.sendMessage({ type: 'get-tab-url' }, (resp) => {
      if (resp?.url) syncFromUrl(resp.url);
    });
  });

  $('#btn-run').addEventListener('click', runSearch);
  $('#btn-save').addEventListener('click', showSaveRow);
  $('#btn-confirm-save').addEventListener('click', confirmSave);
  $('#btn-cancel-save').addEventListener('click', () => labelRow.classList.add('hidden'));
  $('#btn-settings').addEventListener('click', () => chrome.runtime.sendMessage({ type: 'open-options' }));

  queryInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') runSearch();
  });

  labelInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') confirmSave();
    if (e.key === 'Escape') labelRow.classList.add('hidden');
  });

  // Request highlights from content script on load
  requestHighlights();
}

// ─── Sync sidebar state from active tab URL ─────────────────────────
function syncFromUrl(url) {
  try {
    const u = new URL(url);
    if (!u.hostname.match(/www\.google\./)) return;
    const q = u.searchParams.get('q');
    const gl = u.searchParams.get('gl');
    const hl = u.searchParams.get('hl');
    if (q !== null) queryInput.value = q;
    if (gl && COUNTRIES.find(c => c.code === gl)) countrySelect.value = gl;
    if (hl && LANGUAGES.find(l => l.code === hl)) langSelect.value = hl;
  } catch {}
}

// ─── Populate dropdowns ─────────────────────────────────────────────
function populateCountries(selected) {
  countrySelect.innerHTML = COUNTRIES
    .map(c => `<option value="${c.code}" ${c.code === selected ? 'selected' : ''}>${c.label}</option>`)
    .join('');
}

function populateLanguages(selected) {
  langSelect.innerHTML = LANGUAGES
    .map(l => `<option value="${l.code}" ${l.code === selected ? 'selected' : ''}>${l.label}</option>`)
    .join('');
}

function onCountryChange() {
  const c = COUNTRIES.find(x => x.code === countrySelect.value);
  if (c) langSelect.value = c.defaultLang;
}

// ─── Run search (navigates active tab) ──────────────────────────────
function runSearch() {
  const q = queryInput.value.trim();
  if (!q) { queryInput.focus(); return; }
  const url = buildSearchUrl({ query: q, country: countrySelect.value, language: langSelect.value });
  if (url) chrome.runtime.sendMessage({ type: 'navigate', url });
}

// ─── Save search ────────────────────────────────────────────────────
function showSaveRow() {
  const q = queryInput.value.trim();
  if (!q) { queryInput.focus(); return; }
  const cLabel = COUNTRIES.find(c => c.code === countrySelect.value)?.label || countrySelect.value;
  labelInput.value = `${q} — ${cLabel}`;
  labelRow.classList.remove('hidden');
  labelInput.focus();
  labelInput.select();
}

async function confirmSave() {
  const q = queryInput.value.trim();
  const label = labelInput.value.trim();
  if (!q || !label) return;

  const entry = {
    id: uuid(), label, query: q,
    country: countrySelect.value, language: langSelect.value,
    tag: '', lastRunAt: null, runCount: 0,
  };
  searches.unshift(entry);
  await storage.setSavedSearches(searches);
  labelRow.classList.add('hidden');
  renderSearches();
}

// ─── Render saved searches ──────────────────────────────────────────
function renderSearches() {
  const sorted = [...searches].sort((a, b) => {
    if (!a.lastRunAt && !b.lastRunAt) return 0;
    if (!a.lastRunAt) return 1;
    if (!b.lastRunAt) return -1;
    return new Date(b.lastRunAt) - new Date(a.lastRunAt);
  });

  if (sorted.length === 0) {
    searchList.innerHTML = '<li class="empty">No saved searches yet.</li>';
    return;
  }

  searchList.innerHTML = sorted.map(s => {
    const flag = getFlagEmoji(s.country);
    return `
      <li class="search-item" data-id="${s.id}">
        <div class="item-flag">${flag}</div>
        <div class="item-info">
          <div class="item-label">${esc(s.label)}</div>
          <div class="item-meta">${esc(s.query)}</div>
        </div>
        <div class="item-actions">
          <button class="item-edit" title="Edit">&#9998;</button>
          <button class="item-delete" title="Delete">&times;</button>
        </div>
      </li>`;
  }).join('');

  bindSearchItems();
}

function bindSearchItems() {
  // Click anywhere on item (except edit/delete) to run
  searchList.querySelectorAll('.search-item').forEach(li => {
    li.addEventListener('click', async (e) => {
      // Don't trigger if clicking edit/delete buttons
      if (e.target.closest('.item-edit') || e.target.closest('.item-delete')) return;
      const s = searches.find(x => x.id === li.dataset.id);
      if (!s) return;
      const url = buildSearchUrl({ query: s.query, country: s.country, language: s.language });
      if (!url) return;
      s.lastRunAt = new Date().toISOString();
      s.runCount = (s.runCount || 0) + 1;
      await storage.setSavedSearches(searches);
      chrome.runtime.sendMessage({ type: 'navigate', url });
      renderSearches();
    });
  });

  searchList.querySelectorAll('.item-delete').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = btn.closest('.search-item').dataset.id;
      const idx = searches.findIndex(x => x.id === id);
      if (idx === -1) return;
      searches.splice(idx, 1);
      await storage.setSavedSearches(searches);
      renderSearches();
    });
  });

  searchList.querySelectorAll('.item-edit').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const li = btn.closest('.search-item');
      const s = searches.find(x => x.id === li.dataset.id);
      if (!s) return;
      li.classList.add('editing');
      li.innerHTML = `
        <div class="edit-form">
          <input type="text" class="edit-label" value="${escAttr(s.label)}" placeholder="Label">
          <input type="text" class="edit-query" value="${escAttr(s.query)}" placeholder="Query">
          <div class="row">
            <select class="edit-country">
              ${COUNTRIES.map(c => `<option value="${c.code}" ${c.code === s.country ? 'selected' : ''}>${c.label}</option>`).join('')}
            </select>
            <select class="edit-lang">
              ${LANGUAGES.map(l => `<option value="${l.code}" ${l.code === s.language ? 'selected' : ''}>${l.label}</option>`).join('')}
            </select>
          </div>
          <div class="row">
            <button class="btn-sm edit-cancel">Cancel</button>
            <button class="btn-sm btn-primary edit-save">Save</button>
          </div>
        </div>`;
      li.querySelector('.edit-cancel').addEventListener('click', () => renderSearches());
      li.querySelector('.edit-save').addEventListener('click', async () => {
        s.label = li.querySelector('.edit-label').value.trim() || s.label;
        s.query = li.querySelector('.edit-query').value.trim() || s.query;
        s.country = li.querySelector('.edit-country').value;
        s.language = li.querySelector('.edit-lang').value;
        await storage.setSavedSearches(searches);
        renderSearches();
      });
    });
  });
}

// ─── Highlights (ask content script for results) ────────────────────
function requestHighlights() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs[0]) return;
    chrome.tabs.sendMessage(tabs[0].id, { type: 'get-highlights' }, (resp) => {
      if (chrome.runtime.lastError || !resp) {
        highlightsEl.innerHTML = '<span class="label muted">Navigate to a Google search to see highlights.</span>';
        return;
      }
      if (resp.matches && resp.matches.length > 0) {
        highlightsEl.innerHTML = '<span class="label">Found on this page</span>' +
          resp.matches.map(m =>
            `<a href="#" class="found-link" data-pos="${m.position}" style="color:${m.color}">
              ${esc(m.label)} @ <strong>#${m.position}</strong>
            </a>`
          ).join('');
        highlightsEl.querySelectorAll('.found-link').forEach(a => {
          a.addEventListener('click', (e) => {
            e.preventDefault();
            chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
              if (tabs[0]) {
                chrome.tabs.sendMessage(tabs[0].id, { type: 'scroll-to', position: parseInt(a.dataset.pos) });
              }
            });
          });
        });
      } else {
        highlightsEl.innerHTML = '<span class="label muted">No tracked domains found on this page.</span>';
      }
    });
  });
}

// ─── Helpers ────────────────────────────────────────────────────────
function esc(s) {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

function escAttr(s) {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function getFlagEmoji(cc) {
  if (!cc || cc.length !== 2) return '&#9654;';
  const code = cc.toUpperCase();
  return String.fromCodePoint(0x1F1E6 + (code.charCodeAt(0) - 65), 0x1F1E6 + (code.charCodeAt(1) - 65));
}

init();
