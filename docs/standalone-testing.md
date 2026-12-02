# Standalone verification — October 16, 2026

The deliverable was opened using `file:///…/VOID-III.html`. Localhost testing alone was not used to establish standalone support. Automated runs used isolated Chromium profiles on macOS; Safari was checked manually. Tests use real public HTTP destinations through the bundled libcurl/Wisp transport, including httpbin-hosted test documents. Public endpoints can change or rate-limit subsequent runs.

## Executed checks

- `npm test`: 16 passing unit tests, covering existing settings/navigation utilities and standalone URL validation, AST rewriting, cookies, unavailable storage, profile imports and bookmark memory fallback.
- `npm run test:standalone`: 13 passing browser checks. These cover file startup, embedded assets, real HTTPS HTML, CSS/images/scripts, fetch/XHR/cookie round trips, independent live tabs, address editing with double slashes, history/storage, GET/POST forms, redirects, bookmarks/layouts, all Settings sections, custom colors, Quick Settings, Google confirmation, shortcut recording/conflicts/reset, metrics, context menu, utility panel and persistence after refresh/reopening the same file path. No application runtime errors were captured.
- `node tests/standalone-extra.mjs`: five passing checks for an ES module graph, dynamic script insertion, external CSS and a font, a nested transformed iframe, and a real WebSocket echo. No application runtime errors were captured.
- `node tests/standalone-portability.mjs`: four passing checks for profile export/import with confirmation, embedded source/license downloads, offline interface/fonts, and unavailable localStorage with temporary preferences. The separate unit test verifies bookmarks in memory when storage is denied.
- `node tests/standalone-lifecycle.mjs`: five passing checks for fetch cancellation, meta-refresh navigation through the relay, Stop/closed-frame cleanup, the configured panic shortcut, and absence of runtime errors during these operations.
- `node tests/google-diagnostic.mjs`: passed the real-network check that Google’s JavaScript retry interstitial produces a clear compatibility error. This does not establish successful Google search.
- `npm run test:overhaul`: 15 passing hosted-interface regression checks after the shared persistence/profile changes. These include bookmark reordering, layout changes retaining live tabs, reduced motion, appearance extremes and narrow layouts.

Machine-readable results are in `test-results/`. The main standalone suite also produces desktop and narrow-viewport screenshots. These tests exercise cleanup behavior; they are not a long-duration heap or memory-leak certification.

## Safari

Safari 27.0.1 opened the generated file directly, rendered the complete interface, connected the proxy, and displayed Example Domain fetched through it. Adding a bookmark and changing to Midnight persisted across refresh. The Appearance section and its nine sliders remained accessible. This was a basic manual check, not the entire automated Chromium suite. Firefox and Windows/Linux browsers were not tested.

## Comparison with the supplied reference

`tests/reference/compare.mjs` opened both GUST and VOID III as local files under comparable conditions. Both rendered Example Domain, httpbin HTML, a redirect to Example Domain, and Wikipedia. The reference produced relay failures and WASM “memory access out of bounds” errors during some runs; those errors were not seen in VOID III's comparison run. See `test-results/reference-comparison.json`.

A separate Bing comparison found an incomplete search page in both applications: the header rendered, but result content was not visible. HTML containing results is not equivalent to working search. The final VOID III comparison captured no runtime errors. See `test-results/search-comparison.json`.

A broader dynamic-fixture comparison was attempted, but GUST's relay-benchmark overlay interrupted interaction and the automation encountered a frame-management assertion. That comparison is inconclusive, not a pass. VOID III's own dynamic fixture, forms, storage, modules, iframe and WebSocket checks above did execute successfully. Full functional parity with every reference heuristic has not been established.

A direct libcurl relay probe returned HTTPS 200 through Mercury, Anura, Mages and Motor-cycle. Terbium timed out in that probe. This is a point-in-time availability observation, not a guarantee or an endorsement of these operators.

## Search compatibility findings

The four search URL constructors, synchronized preferences and Google's confirmation were tested. Usable search results were **not** established for all four providers:

- DuckDuckGo returned a human-verification challenge. It was not solved or bypassed.
- Google did not produce usable results. A diagnostic isolated its JavaScript-enable retry interstitial; the final adapter reports that known unsupported interstitial as a page error. The interface remained responsive in that diagnostic. Earlier multi-engine runs timed out waiting for search completion.
- Bing rendered a header with missing visible results, also reproduced in GUST.
- Brave returned HTTP 429; VOID III displayed the actual failure with Retry.

These are genuine compatibility limits. They are not counted as successful search-result tests. Public search behavior depends on provider scripts and relay reputation. See the architecture document for unsupported APIs, cookie-model limitations and security boundaries.

## Reproducing the artifact

Run `npm ci` and `npm run build:standalone` as a developer, then open the generated `VOID-III.html` directly. End users do not need these tools. The final documentation-only rebuild does not change the application bundle. Browser checks need a compatible local Chromium binary and network access to a working public relay; the offline interface check deliberately disables networking.

## Privacy update

The subsequent privacy, host-tab customization and Panic Key update has a separate executed test record in `docs/privacy-testing.md`, including 15 focused browser checks, 19 unit checks, the Safari check boundary, and an external certificate failure in the hosted regression run.
