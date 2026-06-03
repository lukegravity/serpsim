# SERP Sim — Chrome Extension Build Spec

A personal Chrome extension that replicates the Nightwatch SEO Search Simulator workflow: run geo/language-targeted Google searches, save them for one-click reruns, and highlight target domains in the results.

Manifest V3. Vanilla JS, no framework, no build step.

---

## 1. Functionality

**Must have**
- Run a Google search from any saved country + language
- Save searches with a label for later one-click execution
- Edit / delete / reorder saved searches
- Highlight configured target domains in the resulting SERP
- Disable Google personalisation (`pws=0`) and pull top 100 (`num=100`)

**Nice to have (defer if it's friction)**
- Group saved searches by folder/tag (e.g. brand vs non-brand)
- Export/import saved searches as JSON
- "Run all" button — opens every saved search in sequential tabs

---

## 2. URL Construction

For each search, build:

```
https://www.google.{tld}/search?q={encoded_query}&hl={lang}&gl={country}&pws=0&num=100&gws_rd=cr
```

- `{tld}` — country TLD (`com`, `co.uk`, `ca`, `it`, `com.ng`)
- `{country}` — ISO-3166 alpha-2 lowercase (`us`, `gb`, `ca`, `it`, `ng`)
- `{lang}` — language code (`en`, `it`)
- `pws=0` — disables personalisation
- `num=100` — top 100 organic results
- `gws_rd=cr` — prevents redirect to local TLD

Open in a new tab via `chrome.tabs.create({ url })`.

**Note on UULE:** Skipping in v1. Country-level via `gl` + country TLD is sufficient for the listed markets. Add UULE later only if city-level precision is needed.

---

## 3. Country / Language Reference

Seed this list in `js/countries.js` as the dropdown source:

```javascript
export const COUNTRIES = [
  { code: 'us', label: 'United States',    tld: 'com',    defaultLang: 'en' },
  { code: 'ca', label: 'Canada',           tld: 'ca',     defaultLang: 'en' },
  { code: 'gb', label: 'United Kingdom',   tld: 'co.uk',  defaultLang: 'en' },
  { code: 'it', label: 'Italy',            tld: 'it',     defaultLang: 'it' },
  { code: 'ng', label: 'Nigeria',          tld: 'com.ng', defaultLang: 'en' },
  { code: 'au', label: 'Australia',        tld: 'com.au', defaultLang: 'en' },
  { code: 'de', label: 'Germany',          tld: 'de',     defaultLang: 'de' },
  { code: 'fr', label: 'France',           tld: 'fr',     defaultLang: 'fr' },
  { code: 'es', label: 'Spain',            tld: 'es',     defaultLang: 'es' },
  { code: 'br', label: 'Brazil',           tld: 'com.br', defaultLang: 'pt' },
  { code: 'mx', label: 'Mexico',           tld: 'com.mx', defaultLang: 'es' },
  { code: 'in', label: 'India',            tld: 'co.in',  defaultLang: 'en' },
  { code: 'jp', label: 'Japan',            tld: 'co.jp',  defaultLang: 'ja' },
];

export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'it', label: 'Italian' },
  { code: 'de', label: 'German' },
  { code: 'fr', label: 'French' },
  { code: 'es', label: 'Spanish' },
  { code: 'pt', label: 'Portuguese' },
  { code: 'ja', label: 'Japanese' },
];
```

Order the countries dropdown alphabetically except surface the user's most-used at the top (track usage count in storage, sort by it).

---

## 4. Storage Schema (`chrome.storage.local`)

```javascript
{
  savedSearches: [
    {
      id: 'uuid-v4',
      label: 'MetaWin Casino — US',
      query: 'metawin casino',
      country: 'us',
      language: 'en',
      tag: 'metawin-brand',         // optional grouping
      lastRunAt: '2026-06-02T08:14:00Z',
      runCount: 47
    }
  ],
  highlightDomains: [
    { domain: 'metawin.com',  color: '#22c55e', label: 'MetaWin' },
    { domain: 'wowvegas.com', color: '#22c55e', label: 'WOW Vegas' },
    { domain: 'fanbase.com',  color: '#22c55e', label: 'Fanbase' },
    { domain: 'stake.com',    color: '#f59e0b', label: 'Stake (comp)' }
    // user adds/edits in options page
  ],
  defaults: {
    country: 'us',
    language: 'en'
  }
}
```

All reads/writes via a thin wrapper in `js/storage.js` so the rest of the code doesn't touch `chrome.storage` directly.

---

## 5. File Structure

```
serp-sim/
├── manifest.json
├── popup.html
├── popup.css
├── popup.js
├── options.html
├── options.css
├── options.js
├── content.js                  // injected into Google SERPs for highlighting
├── content.css                 // highlight styles
├── js/
│   ├── countries.js
│   ├── storage.js              // chrome.storage wrapper
│   ├── url-builder.js          // builds the Google search URL
│   └── utils.js                // uuid, debounce, etc.
├── icons/
│   ├── icon-16.png
│   ├── icon-48.png
│   └── icon-128.png
└── README.md
```

---

## 6. `manifest.json`

```json
{
  "manifest_version": 3,
  "name": "SERP Sim",
  "version": "0.1.0",
  "description": "Geo/language-targeted Google searches with saved queries.",
  "permissions": ["storage", "tabs"],
  "host_permissions": [
    "*://www.google.com/*",
    "*://www.google.co.uk/*",
    "*://www.google.ca/*",
    "*://www.google.it/*",
    "*://www.google.com.ng/*",
    "*://www.google.com.au/*",
    "*://www.google.de/*",
    "*://www.google.fr/*",
    "*://www.google.es/*",
    "*://www.google.com.br/*",
    "*://www.google.com.mx/*",
    "*://www.google.co.in/*",
    "*://www.google.co.jp/*"
  ],
  "action": {
    "default_popup": "popup.html",
    "default_icon": {
      "16": "icons/icon-16.png",
      "48": "icons/icon-48.png",
      "128": "icons/icon-128.png"
    }
  },
  "options_page": "options.html",
  "content_scripts": [
    {
      "matches": ["*://www.google.*/search*"],
      "js": ["content.js"],
      "css": ["content.css"],
      "run_at": "document_idle"
    }
  ]
}
```

`host_permissions` must explicitly list every Google TLD the user can search from. Extend the list when you add countries.

---

## 7. Popup UI (`popup.html`)

Width ~380px. Two stacked panels.

```
┌─────────────────────────────────────┐
│ SERP Sim              [⚙ settings]  │
├─────────────────────────────────────┤
│ Quick search                        │
│ ┌─────────────────────────────────┐ │
│ │ query input                     │ │
│ └─────────────────────────────────┘ │
│ Country [US ▼]    Language [EN ▼]   │
│ [ Run ]              [ Save ]       │
├─────────────────────────────────────┤
│ Saved searches              [+ new] │
│ ─────────────────────────────────── │
│ ▶ MetaWin Casino — US    [✏] [🗑]   │
│ ▶ MetaWin Slots — US     [✏] [🗑]   │
│ ▶ crypto dice games — UK [✏] [🗑]   │
│ ▶ Legend of Tartarus — IT[✏] [🗑]   │
│ ...                                 │
└─────────────────────────────────────┘
```

**Interactions:**
- ▶ on a saved search → opens new tab with constructed URL, increments `runCount`, updates `lastRunAt`
- ✏ → inline edit (label, query, country, language)
- 🗑 → delete with single-step undo (toast at bottom)
- `[+ new]` → adds whatever is in the quick-search inputs as a new saved search
- `[Save]` → same as `[+ new]` but prompts for a label first
- ⚙ → opens options page

Order saved searches by `lastRunAt DESC` so the morning routine surfaces yesterday's run at the top.

Persist popup state between opens (last selected country/language).

---

## 8. Options Page (`options.html`)

For managing things you don't change often. Three sections:

1. **Highlight domains** — table editor with columns: Domain, Label, Color (color picker), Actions. Pre-seed with the brand domains.
2. **Defaults** — default country & language for new searches.
3. **Backup** — Export saved searches as JSON / Import from JSON.

---

## 9. Content Script (Highlighting)

`content.js` runs on every Google search results page.

**Behaviour:**
1. On `document_idle`, fetch `highlightDomains` from storage
2. Find every organic result block. Robust selector: `div[data-hveid] a[href]:not([href^="/search"]):not([href^="https://www.google."])` — but check current Google DOM and adjust; Google changes this regularly
3. For each result link, extract the hostname and match against `highlightDomains` (suffix match, so `news.metawin.com` matches `metawin.com`)
4. On match: add a CSS class with the configured color, inject a small ribbon/badge with the label and position number (1, 2, 3...)
5. Add a floating summary widget bottom-right: "Found: MetaWin @ #4, Stake @ #12" — clickable to scroll to that result

**`content.css`:**
- `.serp-sim-highlight` — left border + subtle background tint using the domain's color
- `.serp-sim-badge` — small pill showing label + position
- `.serp-sim-summary` — fixed bottom-right widget

Selectors will drift as Google changes its DOM. Keep selectors in one constant block at the top of `content.js` so future fixes are one-line edits.

---

## 10. `url-builder.js` (the core logic)

```javascript
import { COUNTRIES } from './countries.js';

export function buildSearchUrl({ query, country, language }) {
  const countryConfig = COUNTRIES.find(c => c.code === country);
  if (!countryConfig) throw new Error(`Unknown country: ${country}`);

  const params = new URLSearchParams({
    q: query,
    hl: language,
    gl: country,
    pws: '0',
    num: '100',
    gws_rd: 'cr'
  });

  return `https://www.google.${countryConfig.tld}/search?${params.toString()}`;
}
```

Single source of truth. Both popup and any future "run all" feature call this.

---

## 11. Implementation Order

1. **Skeleton** — manifest, file structure, empty popup that opens. Load unpacked, confirm it appears in Chrome.
2. **URL builder + quick search** — input + dropdowns + Run button. No storage yet. Confirm it opens the right localised SERP.
3. **Storage wrapper + saved searches** — Save button, list rendering, run/delete/edit. This is the core of the rebuild.
4. **Options page** — defaults + JSON import/export. Quick win.
5. **Highlight content script** — start with hardcoded domains, then wire to storage. Test on a real SERP.
6. **Highlight management UI** in options page.
7. **Polish** — keyboard shortcuts (Cmd+Enter to run), debounced label edits, undo toast, usage-based country sort.

Each step is independently testable. Stop after step 3 if everything else feels like gold-plating — the saved-search workflow is the whole point.

---

## 12. Install (Development)

1. Clone the repo
2. `chrome://extensions` → toggle Developer mode
3. Click "Load unpacked" → select the extension folder
4. Pin the icon to the toolbar
5. After any code change: hit the reload icon on the extension card

For personal use, no need to package or submit to the Web Store. If sharing with the wider team later, pack as `.crx` and distribute internally, or publish unlisted to Web Store.

---

## 13. Known Gotchas

- **Google DOM changes break the content script.** Selectors in `content.js` need to be in one place and easy to update. Test against a real SERP after every Chrome update.
- **Google may rate-limit / CAPTCHA on heavy use.** Each search is just a normal browser tab, so this is the same risk as manual searching. "Run all 20 saved searches" sequentially is fine; doing it ten times in a row probably isn't.
- **`gl` is a hint, not a guarantee.** Google occasionally still localises based on IP for some queries. If results look wrong, the answer is usually "use a VPN to that country" rather than fixing the extension.
- **MV3 service workers go idle.** Doesn't matter here since all logic is in popup/content scripts, but don't add a persistent background script expecting it to stay alive.
