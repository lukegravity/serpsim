const DEFAULTS = {
  savedSearches: [],
  highlightDomains: [
    { domain: 'metawin.com',  color: '#22c55e', label: 'MetaWin' },
    { domain: 'wowvegas.com', color: '#22c55e', label: 'WOW Vegas' },
    { domain: 'fanbase.com',  color: '#22c55e', label: 'Fanbase' },
    { domain: 'stake.com',    color: '#f59e0b', label: 'Stake (comp)' },
  ],
  defaults: {
    country: 'us',
    language: 'en'
  },
  sortOrder: 'alpha',           // alpha | newest | most-saved
  accordionsCollapsed: false,   // default state for new accordion groups
  collapsedRegions: [],         // persisted list of collapsed country codes
};

async function get(keys) {
  return chrome.storage.local.get(keys);
}

async function set(data) {
  return chrome.storage.local.set(data);
}

export async function init() {
  const existing = await get(null);
  const merged = { ...DEFAULTS, ...existing };
  await set(merged);
  return merged;
}

export async function getSavedSearches() {
  const { savedSearches } = await get('savedSearches');
  return savedSearches || [];
}

export async function setSavedSearches(searches) {
  await set({ savedSearches: searches });
}

export async function addSavedSearch(search) {
  const searches = await getSavedSearches();
  searches.unshift(search);
  await setSavedSearches(searches);
  return searches;
}

export async function updateSavedSearch(id, updates) {
  const searches = await getSavedSearches();
  const idx = searches.findIndex(s => s.id === id);
  if (idx === -1) return searches;
  searches[idx] = { ...searches[idx], ...updates };
  await setSavedSearches(searches);
  return searches;
}

export async function deleteSavedSearch(id) {
  const searches = await getSavedSearches();
  const filtered = searches.filter(s => s.id !== id);
  await setSavedSearches(filtered);
  return filtered;
}

export async function getHighlightDomains() {
  const { highlightDomains } = await get('highlightDomains');
  return highlightDomains || [];
}

export async function setHighlightDomains(domains) {
  await set({ highlightDomains: domains });
}

export async function getDefaults() {
  const { defaults } = await get('defaults');
  return defaults || DEFAULTS.defaults;
}

export async function setDefaults(defaults) {
  await set({ defaults });
}

export async function getSortOrder() {
  const { sortOrder } = await get('sortOrder');
  return sortOrder || DEFAULTS.sortOrder;
}

export async function setSortOrder(sortOrder) {
  await set({ sortOrder });
}

export async function getAccordionsCollapsed() {
  const { accordionsCollapsed } = await get('accordionsCollapsed');
  return accordionsCollapsed ?? DEFAULTS.accordionsCollapsed;
}

export async function setAccordionsCollapsed(val) {
  await set({ accordionsCollapsed: val });
}

export async function getCollapsedRegions() {
  const { collapsedRegions } = await get('collapsedRegions');
  return collapsedRegions || [];
}

export async function setCollapsedRegions(regions) {
  await set({ collapsedRegions: regions });
}
