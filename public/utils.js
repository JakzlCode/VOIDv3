import { searchUrl,shortcutSearch } from './search.js';
export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
export const settingsSections=['general','appearance','browsing','shortcuts','privacy','advanced','about'];
export function internalRoute(url) {
  if(url==='void://appearance')return 'void://settings/appearance';
  if(url==='void://credits')return 'void://settings/about';
  if(url==='void://settings')return 'void://settings/general';
  return url;
}
export const isInternal=url=>['void://home','void://newtab','void://appearance','void://credits','void://settings'].includes(url)||settingsSections.some(section=>url===`void://settings/${section}`);
export const isSettings=url=>internalRoute(url).startsWith('void://settings/');

export function destination(input, engine = 'bing',customEngines=[],engineOverrides={}) {
  const value = String(input).trim();
  if (!value) return 'void://newtab';
  if (isInternal(value)) return internalRoute(value);
  if (/^void:/i.test(value)) throw new Error('That VOID III page does not exist.');
  let candidate = value;
  const scheme = /^[a-z][a-z\d+.-]*:/i.test(value);
  const hostWithPort = /^(?:localhost|(?:[\w-]+\.)+[\w-]+|\[[\da-f:]+\]):\d+(?:[/?#]|$)/i.test(value);
  if (scheme && !hostWithPort && !/^https?:/i.test(value)) throw new Error('Enter an HTTP or HTTPS website address.');
  if (!/^https?:/i.test(candidate)) {
    if (/\s/.test(candidate) || !/^(?:localhost|(?:[\p{L}\d-]+\.)+[\p{L}\d-]+|\[[\da-f:]+\])(?::\d+)?(?:[/?#]|$)/iu.test(candidate)) {
      const shortcut=shortcutSearch(value,customEngines,engineOverrides);
      return searchUrl(shortcut?.query??value,shortcut?.engine??engine,customEngines,engineOverrides);
    }
    candidate = `https://${candidate}`;
  }
  let url;
  try { url = new URL(candidate); } catch { throw new Error('This website address is invalid.'); }
  if (/[\s%]/.test(url.hostname)) throw new Error('Invalid hostname in this website address.');
  if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password) throw new Error('Enter a website address without embedded credentials.');
  return url.href;
}

export function webDestination(value) {
  try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : null; } catch { return null; }
}

export const pageTitle = url => {
  const internal = { 'void://home':'Home','void://newtab': 'New tab', 'void://settings': 'Settings' };
  return (isSettings(url) ? 'Settings' : internal[url]) || (() => { try { return new URL(url).hostname; } catch { return 'Web page'; } })();
};

export function isSearchInput(input) {
  const value=String(input).trim();
  if(!value||isInternal(value)||/^https?:/i.test(value))return false;
  const domain=/^(?:localhost|(?:[\p{L}\d-]+\.)+[\p{L}\d-]+|\[[\da-f:]+\])(?::\d+)?(?:[/?#]|$)/iu;
  return /\s/.test(value)||!domain.test(value);
}
