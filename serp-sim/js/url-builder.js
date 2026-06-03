import { COUNTRIES } from './countries.js';

export function buildSearchUrl({ query, country, language }) {
  const countryConfig = COUNTRIES.find(c => c.code === country);
  if (!countryConfig) throw new Error(`Unknown country: ${country}`);

  const params = new URLSearchParams({
    igu: '1',         // anonymous/basic Google interface (no login, no personalisation)
    gl: country,
    hl: language,
    q: query,
    num: '100',
    gws_rd: 'cr',     // prevent redirect to local TLD
  });

  // Cache-bust to prevent stale results
  params.append('t', Date.now().toString());

  return `https://www.google.${countryConfig.tld}/search?${params.toString()}`;
}
