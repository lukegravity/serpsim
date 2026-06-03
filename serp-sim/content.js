// SERP Sim — Content script for Google SERPs
// Handles: domain highlighting + responding to simulator queries

// Main result link selectors — these target the primary link of each result,
// not links within descriptions or sitelinks.
// igu=1 mode uses: div.yuRUbf a, div.kCrYT a (older), a.zReHs
// Standard mode uses: div.yuRUbf a
const MAIN_LINK_SELECTORS = [
  '#rso div.yuRUbf a[href^="http"]',
  '#rso a.zReHs[href^="http"]',
  '#search div.yuRUbf a[href^="http"]',
].join(', ');

let highlightMatches = [];

(async function () {
  const { highlightDomains } = await chrome.storage.local.get('highlightDomains');
  if (!highlightDomains || highlightDomains.length === 0) return;

  const domainMap = new Map();
  for (const d of highlightDomains) domainMap.set(d.domain.toLowerCase(), d);

  const mainLinks = document.querySelectorAll(MAIN_LINK_SELECTORS);
  let position = 0;
  const badgedCards = new Set();

  for (const link of mainLinks) {
    let hostname;
    try { hostname = new URL(link.href).hostname.toLowerCase(); } catch { continue; }

    let matched = domainMap.get(hostname);
    if (!matched) {
      for (const [domain, config] of domainMap) {
        if (hostname.endsWith('.' + domain)) { matched = config; break; }
      }
    }
    if (!matched) continue;

    // Find the result card — walk up from the link to find a sensible container
    // Try specific result wrappers first, then fall back
    const card = link.closest('div.tF2Cxc')?.parentElement  // standard result container
      || link.closest('div[data-hveid]')
      || link.closest('.g');

    if (!card || badgedCards.has(card)) continue;
    badgedCards.add(card);
    position++;

    highlightMatches.push({ label: matched.label, color: matched.color, position, element: card });

    card.classList.add('serp-sim-highlight');
    card.style.setProperty('--serp-sim-color', matched.color);

    const badge = document.createElement('span');
    badge.className = 'serp-sim-badge';
    badge.textContent = `#${position} ${matched.label}`;
    badge.style.setProperty('--serp-sim-color', matched.color);
    card.style.position = 'relative';
    card.insertBefore(badge, card.firstChild);
  }
})();

// Respond to messages from the simulator
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'get-highlights') {
    sendResponse({
      matches: highlightMatches.map(m => ({ label: m.label, color: m.color, position: m.position })),
    });
  }
  if (msg.type === 'scroll-to') {
    const target = highlightMatches.find(m => m.position === msg.position);
    if (target) target.element.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
});
