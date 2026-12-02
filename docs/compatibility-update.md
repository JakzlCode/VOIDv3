# VOID III 1.2.0 — compatibility and verification

Verified October 16–17, 2026 (machine-readable records use UTC). The deliverable is the root `VOID-III.html`. It opens directly through `file://`; the frontend, fonts, icons, parser and networking WASM are embedded. Browsing still requires a reachable public Wisp relay and destination.

## Changes delivered

- Preserved the existing UI and libcurl/Wisp document-rewriting engine. The complete supplied reference inventory and architecture audit are recorded in `reference-analysis.md` and `tests/reference/source-inventory.json`. Both applications contain the same 1,406,587-byte WASM payload, SHA-256 `fe42bbcbd90b06c020ee4e0f11b86e8a671bfbb8fea3ee27200b116b7286dea9`; a different WASM version was not the compatibility explanation.
- Fixed removal of non-stylesheet LINK metadata. Spotify reads a translation-metadata LINK; deleting it caused a null `getAttribute` failure. Metadata and nonce attributes now survive transformation. Network hints are disabled without destroying their metadata.
- Fixed dynamic script integrity handling, original script-URL discovery, aliased window/document location access, destructured `location` bindings, author base URLs, unquoted CSS imports, and native CSS import layer/media semantics.
- Dynamic ordinary DOM insertion no longer waits for descendant images to download. Background assets no longer block initial document display. Module loading avoids a redundant resource fetch.
- Corrected cross-origin GET fetch Origin headers, same-origin referrers, cookie default paths, and redirect method/body-header handling. Security checks remain enabled. Workers, IndexedDB, DRM and native-origin authentication are not fabricated.
- Added a 25-second request limit, bounded redirect handling, foreground scheduling and immediate queued-request cancellation. A safe GET/HEAD transient transport failure gets at most one retry. POSTs, certificate failures, explicit rejections and challenges are not automatically retried. HTTP 429 establishes a bounded origin cooldown using Retry-After where available.
- Relay failover requires a genuinely failed active relay handshake after HTTP handlers drain. Website status codes and rate limits do not cause relay rotation. Coalescing is limited to identical in-flight resource GETs in the same navigation; dynamic API reads are not cached together.
- Added measured initialization, request queue/header/body, HTML transformation and JavaScript transformation timings to existing metrics. Unavailable measurements remain unavailable.
- Combined the footer into one bar while preserving Metrics and status-control dimensions. Added version 1.2.0 from package/build metadata, centered the SVG geometry, added the shared Control spacing slider with persistence/default/reset, and added the bookmarks-bar context-menu toggle.
- Removed the entire Widgets feature, its handle, panel, listener code, styles and icon. Browser Metrics remains.

## Live website comparison

`tests/compatibility.mjs` tested the same URLs in fresh standalone VOID III and reference instances, with the selected Wisp endpoint pinned to `wss://wisp.mercurywork.shop/`. The reference additionally runs its own background relay benchmarks. The canonical record is `test-results/compatibility-after.json`. Provider behavior changes over time; these are observations, not availability guarantees.

- **DuckDuckGo — external service restriction in VOID III; remaining compatibility difference.** VOID III received a human-verification challenge, including in a headed Chromium check. No usable results were counted. The reference displayed ten results. Its result-link follow-up changed the address but did not verify a loaded destination. The reference's hardcoded browser headers differ from VOID III's genuine browser headers; this has not been established as the sole cause. No challenge was solved or bypassed.
- **Google — external service restriction, with verification compatibility unverified.** Both applications received unusual-traffic verification instead of results. VOID III no longer replaces genuine HTML interstitials with a blanket custom error. A challenge-script error remains; successful verification and actual results were not demonstrated. The Google warning remains.
- **Bing — inconclusive.** VOID III reported a TLS certificate-validation failure. The pinned reference test did not produce a rendered destination either. An earlier exploratory reference run showed results under different conditions, which is insufficient for a parity claim. Certificate verification was not disabled.
- **Brave — external rate limit in VOID III; remaining compatibility difference.** VOID III accurately reported HTTP 429 without relay rotation or repeated retries. The reference body contained real W3C/MDN search results, although the harness's outdated result-link selector counted zero. Result-link navigation was not verified. No rate-limit evasion was attempted.
- **Spotify — partially working in both applications.** VOID III previously showed “Something went wrong”; after the metadata/runtime fixes it initializes the browse shell. An actual click on English opened the populated language dialog (`spotify-interaction.json`). Catalog completion, authentication and playback were not demonstrated. Opaque-origin IndexedDB and native presentation restrictions remain. No DRM capability was simulated.

The general regression fixtures also exercised redirects, cookies, forms, fetch/XHR, modules, nested frames, resource rewriting, and WebSocket echo. A public CC0 MP3 was fetched through the proxy, decoded and played after a trusted click (`media.json`). This validates buffered audio playback, not streaming/range support or DRM. Retry and relay-failure edge cases were tested with a controlled transport double, not a live forced relay outage.

## Measured performance

`tests/performance.mjs` used a real HTTP fixture with a deliberately delayed four-second image and an interactive counter, three runs per VOID III version:

- Median first visible heading: **5,256 ms before → 988 ms after**.
- Median clickable counter response: **5,436 ms before → 1,072 ms after**.
- Median initialization: **1,463 ms before → 1,920 ms after**; startup did not improve in this sample.

Deferring noncritical resources explains the improvement in this specific fixture. It is not a general website-speed claim. Only one of three reference runs yielded a valid interaction measurement; a tutorial overlay and harness timeout invalidated the others. Reference performance comparison is inconclusive. Raw samples are in `test-results/performance.json`.

## Official host-tab icons

The follow-up requested on October 17 replaces all alternative pictograms with twelve official Google and Microsoft product icons. Google PNGs come from `www.gstatic.com`; Microsoft SVGs come from `static2.sharepointonline.com`. The original artwork is embedded unchanged. `scripts/tab-icons.mjs` retrieves and validates the sources; `licenses/standalone/tab-icons-NOTICE.txt` records every source URL, SHA-256 hash and owner. The third-party artwork is not relabeled as original VOID III artwork or licensed under the application's AGPL source license. Ownership is credited in About & Credits and the bundled notices.

The standalone build now embeds PNG assets as well as SVGs, without runtime asset-server requests. Preset names no longer carry the alternative-icon suffix. Existing saved preset IDs and uploads retain their meaning; choosing a preset updates one canonical favicon link, its correct MIME type, the host document title and the preview. Default and Blank retain the original V and transparent icon. Internal proxied page titles remain independent.

The offline icon test compares every product's actual favicon data URL byte-for-byte with its downloaded source, checks the matching preview/MIME type, and decodes all fourteen choices at 16 and 32 pixels. It also checks refresh, reopening the same file and about:blank. Custom PNG/JPEG/ICO and validated static SVG uploads retain size/type validation, conversion and persistence. Native Chromium tab-strip checks of this follow-up build confirmed the official Google Docs and Microsoft Word favicons with their matching host titles, then restored VOID III. All other presets were verified by exact embedded bytes and offline image decoding.

## Executed checks

The required commands were executed successfully:

- `npm test`: **29/29** unit checks.
- `npm run test:standalone`: **13/13**.
- `node tests/standalone-extra.mjs`: **5/5**.
- `node tests/standalone-portability.mjs`: **4/4**.
- `node tests/standalone-lifecycle.mjs`: **5/5**.
- `npm run test:overhaul`: **15/15**.

For the October 17 official-icon follow-up, the 29 unit checks, 14 offline icon presets (plus persistence/about:blank checks), 15 privacy checks and 8 targeted browser regressions were rerun. The six-command results above remain the broader compatibility-update record.

Additional checks: `node tests/proxy-refinement.mjs` **8/8**; `node tests/privacy.mjs` **15/15**; `node tests/icons.mjs` **14/14**; `node tests/media.mjs` passed. Application-error arrays were empty in these regression suites. This does not imply remote sites produced no errors: provider restrictions and Spotify capability errors above remain recorded separately.

The final standalone build was opened directly from disk in Chromium. These updated browser suites used the Playwright-matched Chromium 141.0.7390.37. Safari was not rerun for this update. Nested-frame assertions read the browser's actual rendered frame through CDP because Playwright did not register that opaque nested frame; the screenshot and DOM both confirmed its content. Tests do not disable browser security or install application runtime dependencies for end users.

## Remaining limits

No search provider is claimed fully reliable by this report. Spotify is not claimed to support sign-in or playback. Full native-origin storage, workers, streaming, DRM and browser-specific capabilities remain outside this document-rewriting architecture. Requests are buffered and capped at 64 MiB. SameSite/partitioned-cookie behavior, CORS preflights, complex import maps, eval-generated navigation and some CSSOM resource changes are incomplete. A public relay operator controls availability and DNS/network access. See `standalone.md` for the security and portability boundaries.
