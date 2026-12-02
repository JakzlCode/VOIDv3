# Tabs, Settings search, Paper and logo update

Implemented and verified October 18, 2026. Deliverable: `VOID-III.html`.

## Changes

- The existing horizontal tab strip now sits above the navigation/address toolbar. Bookmarks and page content follow it. The trailing New Tab button remains inside the same scrollable strip. Switching orientation moves this one strip without recreating tabs or page frames. The loading indicator follows the address toolbar, and the narrow-screen sidebar accounts for both top rows.
- Settings has a compact search field between its title and section navigation. `public/settings-search.js` builds one searchable registry from inert copies of the same section markup used to render settings. Labels, descriptions, control identifiers, section names and optional inline keywords are indexed. New rows and sliders are discovered automatically; custom components can provide `data-search-title` and `data-search-keywords`. This avoids a parallel list of settings names or duplicate live controls.
- Search ignores case and extra whitespace, recognizes common plurals/terms, ranks matching names first, and supports arrows, Enter, Escape, clearing and outside dismissal. Selecting a result opens its section, scrolls only the settings panel, focuses its real control and briefly highlights it. Conditional controls can be revealed for inspection without changing their preference. Search state and highlights are temporary.
- Paper surfaces use centralized, accent-derived color mixes: background 4%, sidebar 7%, surface 1.5%, and raised surface 11%, mixed with white. Borders use their own mix. All presets and validated custom colors update the same tokens, including live picker previews and cancel restoration. Neutral text and a separate readable accent-ink color maintain contrast. Void and Midnight keep their existing background values.
- The new logo is one solid purple, centered geometric V. Homepage, sidebar, theme previews, Credits, favicon and default host-tab appearance share the same core SVG. Its three existing asset filenames have identical artwork. The wordmark, official Google/Microsoft presets and uploaded custom icons are unchanged.

No proxy, storage schema or preference migration was replaced. Widgets remains absent.

## Executed verification

- `npm test`: **31/31**.
- `node tests/tabs-settings-paper.mjs`: **10/10**, directly through `file://`, including offline startup, actual layout bounds, tab switching/closing/reopening/overflow, preserved tab IDs/order/selection, all requested search examples, result focus/scroll/highlight, keyboard/empty states, all accent tints and custom picker cancellation/persistence, contrast, unchanged dark backgrounds, and narrow layouts.
- `npm run test:overhaul`: **15/15**, including live proxied-page state across tab-orientation changes, bookmarks, history, shortcuts, settings and metrics.
- `npm run test:standalone`: **13/13**, including real HTTPS documents, scripts, CSS/images, fetch/XHR, cookies, forms, redirects, navigation and persistence.
- `node tests/standalone-extra.mjs`: **5/5**, including modules, dynamic scripts, fonts, nested frames and WebSocket echo.
- `node tests/standalone-portability.mjs`: **4/4**, including profile transfer, embedded notices/source, offline assets and unavailable-storage handling.
- `node tests/standalone-lifecycle.mjs`: **5/5**, including frame isolation, meta navigation, Stop/close cleanup and Panic Key.
- `node tests/icons.mjs`: **14/14** preset checks, plus refresh, reopening and about:blank persistence.
- `node tests/privacy.mjs`: **15/15**, including custom uploads, reset, host identity, about:blank proxy browsing and Panic Key actions.

The new logo was decoded and checked at 16, 32, 64 and 128 pixels for visible coverage, centered bounds and alpha-weighted horizontal centering. SVG raster antialiasing is not assumed to be perfectly mirrored pixel-for-pixel. Dark and light previews and desktop/mobile screenshots were visually inspected. Relevant small text was checked for at least 4.5:1 contrast on Paper's raised surfaces for preset accents. Application runtime error arrays were empty in the browser suites.

Machine-readable records and screenshots are in `test-results/`, including `tabs-settings-paper.json`, `settings-search-paper.png`, `tabs-paper-mobile.png` and `logo-sizes.png`. Tests used Chromium; Safari was not rerun for this update. Existing external-service and proxy capability limitations in `compatibility-update.md` and `standalone.md` still apply; this UI update does not claim new search-provider or Spotify compatibility.
