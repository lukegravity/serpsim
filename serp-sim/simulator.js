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
const resultsFrame = $('#results-frame');
const emptyState = $('#empty-state');

let searches = [];
let sortOrder = 'recent';
let accordionsDefaultCollapsed = false;

// ─── Init ───────────────────────────────────────────────────────────
async function init() {
  await storage.init();
  const defaults = await storage.getDefaults();
  sortOrder = await storage.getSortOrder();
  accordionsDefaultCollapsed = await storage.getAccordionsCollapsed();
  searches = await storage.getSavedSearches();

  // Load persisted collapsed regions
  const savedCollapsed = await storage.getCollapsedRegions();
  if (savedCollapsed.length > 0) {
    for (const r of savedCollapsed) collapsedRegions.add(r);
  } else if (accordionsDefaultCollapsed) {
    // First load with "collapsed" default — collapse all existing regions
    const allCountries = [...new Set(searches.map(s => s.country).filter(Boolean))];
    for (const c of allCountries) collapsedRegions.add(c);
  }

  populateCountries(defaults.country);
  populateLanguages(defaults.language);
  countrySelect.addEventListener('change', onCountryChange);

  renderSearches();

  $('#btn-run').addEventListener('click', runSearch);
  $('#btn-save').addEventListener('click', showSaveRow);
  $('#btn-confirm-save').addEventListener('click', confirmSave);
  $('#btn-cancel-save').addEventListener('click', () => labelRow.classList.add('hidden'));
  $('#btn-settings').addEventListener('click', () => chrome.runtime.openOptionsPage());

  queryInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') runSearch();
  });

  labelInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') confirmSave();
    if (e.key === 'Escape') labelRow.classList.add('hidden');
  });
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

// ─── Run search (loads in iframe) ───────────────────────────────────
function runSearch() {
  const q = queryInput.value.trim();
  if (!q) { queryInput.focus(); return; }

  const url = buildSearchUrl({
    query: q,
    country: countrySelect.value,
    language: langSelect.value,
  });

  resultsFrame.src = url;
  resultsFrame.classList.add('active');
  emptyState.classList.add('hidden');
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

// ─── Track collapsed state for accordions ───────────────────────────
const collapsedRegions = new Set();

// ─── Sort items within a group by label ──────────────────────────────
function itemSortFn(a, b) {
  return a.label.localeCompare(b.label);
}

// ─── Render saved searches (grouped by country) ─────────────────────
function renderSearches() {
  if (searches.length === 0) {
    searchList.innerHTML = '<div class="empty">No saved searches yet.</div>';
    return;
  }

  // Group by country
  const groups = new Map();
  for (const s of searches) {
    const key = s.country || 'other';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(s);
  }

  // Sort items within each group alphabetically
  for (const items of groups.values()) {
    items.sort(itemSortFn);
  }

  // Sort groups based on sortOrder setting
  const sortedGroups = [...groups.entries()].sort((a, b) => {
    const codeA = a[0], codeB = b[0];
    const labelA = COUNTRIES.find(c => c.code === codeA)?.label || codeA;
    const labelB = COUNTRIES.find(c => c.code === codeB)?.label || codeB;

    switch (sortOrder) {
      case 'most-saved':
        return b[1].length - a[1].length; // most searches first
      case 'newest':
        // Most recently added search in each group
        const newestA = Math.max(...a[1].map(s => new Date(s.lastRunAt || 0).getTime()));
        const newestB = Math.max(...b[1].map(s => new Date(s.lastRunAt || 0).getTime()));
        return newestB - newestA;
      case 'alpha':
      default:
        return labelA.localeCompare(labelB);
    }
  });

  // If only one group, render flat (no accordion)
  const useAccordions = sortedGroups.length > 1;

  if (!useAccordions) {
    searchList.innerHTML = sortedGroups[0][1].map(s => renderSearchItem(s, true)).join('');
    bindSearchItems();
    return;
  }

  searchList.innerHTML = sortedGroups.map(([countryCode, items]) => {
    const country = COUNTRIES.find(c => c.code === countryCode);
    const label = country?.label || countryCode.toUpperCase();
    const flag = countryBadge(countryCode);
    const collapsed = collapsedRegions.has(countryCode);

    return `
      <div class="region-group ${collapsed ? 'collapsed' : ''}" data-region="${countryCode}">
        <div class="region-header">
          <span class="chevron">&#9660;</span>
          <span class="region-flag">${flag}</span>
          <span>${esc(label)}</span>
          <span class="region-count">${items.length}</span>
        </div>
        <ul class="region-items">
          ${items.map(s => renderSearchItem(s, false)).join('')}
        </ul>
      </div>`;
  }).join('');

  // Bind accordion toggles (persisted)
  searchList.querySelectorAll('.region-header').forEach(header => {
    header.addEventListener('click', () => {
      const group = header.closest('.region-group');
      const region = group.dataset.region;
      group.classList.toggle('collapsed');
      if (group.classList.contains('collapsed')) {
        collapsedRegions.add(region);
      } else {
        collapsedRegions.delete(region);
      }
      storage.setCollapsedRegions([...collapsedRegions]);
    });
  });

  bindSearchItems();
}

function renderSearchItem(s, showFlag = true) {
  return `
    <li class="search-item" data-id="${s.id}">
      ${showFlag ? `<div class="item-flag">${countryBadge(s.country)}</div>` : ''}
      <div class="item-info">
        <div class="item-label">${esc(s.label)}</div>
        <div class="item-meta">${esc(s.query)}</div>
      </div>
      <div class="item-actions">
        <button class="item-edit" title="Edit">&#9998;</button>
        <button class="item-delete" title="Delete">&times;</button>
      </div>
    </li>`;
}

function bindSearchItems() {
  searchList.querySelectorAll('.search-item').forEach(li => {
    li.addEventListener('click', async (e) => {
      if (e.target.closest('.item-edit') || e.target.closest('.item-delete') || e.target.closest('.edit-form')) return;
      const s = searches.find(x => x.id === li.dataset.id);
      if (!s) return;

      // Update sidebar fields
      queryInput.value = s.query;
      countrySelect.value = s.country;
      langSelect.value = s.language;

      // Run the search
      const url = buildSearchUrl({ query: s.query, country: s.country, language: s.language });
      resultsFrame.src = url;
      resultsFrame.classList.add('active');
      emptyState.classList.add('hidden');

      // Track usage
      s.lastRunAt = new Date().toISOString();
      s.runCount = (s.runCount || 0) + 1;
      await storage.setSavedSearches(searches);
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

// ─── Helpers ────────────────────────────────────────────────────────
function esc(s) {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

function escAttr(s) {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function countryBadge(cc) {
  return `<span class="country-code">${(cc || '??').toUpperCase()}</span>`;
}

init();
