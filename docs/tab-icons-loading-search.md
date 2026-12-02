# Website icons, loading and custom search

Updated October 19, 2026. The standalone deliverable remains `VOID-III.html`. The current V artwork and saved browser preferences are preserved.

## Website tab icons

`engine/site-icons.js` discovers declared icon and shortcut-icon links, with touch icons as a secondary option. URLs resolve against the original document base. If no declared image succeeds, it tries the destination origin's `/favicon.ico`. Requests use the existing transport, run outside the critical rendering path, have a six-second deadline and a 256 KiB response limit, and never use an aggregation service. Explicit HTTP 429 responses stop fallback attempts.

Images are decoded and rasterized to a 32-pixel PNG before crossing into the browser interface. The displayed size is 16 CSS pixels in both tab layouts. SVG scripts, event handlers, embedded documents, styling and external references are removed before decoding. Invalid image content or dimensions fall back to the neutral globe. Temporary decode URLs are always revoked. The in-memory cache holds at most 64 destination origins for ten minutes, deduplicates concurrent requests and cancels unused consumers when documents close or navigate away.

The page runtime watches changes to icon links, including client-side routing changes. Tabs retain their own PNG and origin when selected, reordered, closed/reopened or saved for session restoration. Saved image data is validated again when restored; remote URLs and executable SVG are not accepted as persisted tab icons. Drag tabs to reorder them, or use the tab context menu's directional move commands. Host-tab appearance presets remain independent.

## Loading overlay and toolbar

The overlay covers only the website viewport. Home, Settings, browser controls and the footer remain available. It displays Connecting, Loading or Rendering from actual initialization/navigation states, then yields to the existing page error view on failure. It does not show invented progress percentages.

The renderer finishes critical HTML/CSS/script preparation before the frame initializes. The main document's DOMContentLoaded signal ends the overlay; full-load timing can still arrive later. Persistent fetches, WebSockets, images and background activity do not keep the overlay open. Existing navigation deadlines, cancellation tokens and document identity checks prevent stale completion messages. The interface also has a bounded watchdog. Switching tabs selects the matching page's state, and Home/Settings do not display a website loader. Fades and the spinner respect both reduced-motion controls.

The toolbar now uses one grid with shared spacing tokens and equal outer insets. Navigation buttons, engine selection, address input and Quick Settings align to the same control height. Narrow screens retain a flexible address field instead of relying on absolute positioning. The original reference's show/hide overlay flow was inspected; its styling and timer-based decoration were not copied.

## Custom search engines

The engine menus include **Add Custom Search Engine…**. The custom dialog validates a unique name and an HTTP/HTTPS template containing literal `[query]`. It encodes search text once with `encodeURIComponent`, then substitutes every placeholder. Unsafe schemes, credentials, malformed templates, placeholders in hostnames, duplicate names/shortcuts and duplicate identifiers are rejected. Up to 24 custom engines are retained.

Settings → Browsing contains Add, Edit, Delete and Set default controls. The toolbar, Home, Quick Settings and Browsing use the same preference state. Deleting the selected custom engine falls back to Bing. The four built-in engines remain unchanged, including Google's warning; Startpage is not built in. An optional shortcut such as `my` enables `@my search terms` for one search without changing the default. Direct URLs continue to navigate directly.

Custom engines are included in the existing settings schema and profile export/import. Existing profiles without them continue to import normally. Provider compatibility is unchanged: a correct search URL does not guarantee that the provider will accept a proxy connection.

## Future logo replacement

No new logo was generated. `public/logo-config.js` is the central source configuration, with embedded fallback and optional theme variants. An optional validated raw GitHub or GitHub Pages image loads in the background and falls back locally on failure. There is no fictional repository configured or required at runtime. See [logo source configuration](logo-sources.md). Product icon presets and uploaded host icons are unaffected.

## Executed checks

The existing regression suites and new checks passed 218 checks across 19 suites in isolated Chromium profiles. Results are recorded in `test-results/update-regression.json`, `favicons-loading-search.json`, `favicon-decoding.json` and `loading-overlay.json`, with corresponding logs. The combined record is `test-results/tab-icons-search-verification.json`.

The integrated file test verifies declared SVG icons, a live icon change, independent host branding, tab selection/reordering/orientations, restored cached icons, overlay bounds/cancellation/readiness/errors, reduced motion, custom-engine validation and actual query forwarding, editing/default/deletion synchronization, profile import/export, refresh persistence, and toolbar alignment at 1380, 850 and 390 pixels. A real GitHub `/robots.txt` document also successfully loads GitHub's origin favicon through the proxy; this is an icon-loading check, not a claim that every GitHub application feature was tested.

Decoder checks exercise PNG, JPEG, ICO and SVG, relative URL selection, malicious SVG stripping, invalid responses, excessive dimensions and object-URL cleanup. Controlled logo tests verify remote success/failure and offline embedded fallback without requiring a real external repository. Actual provider pages can still fail or challenge the connection; icons do not change those compatibility limits. Safari was not retested in this update.
