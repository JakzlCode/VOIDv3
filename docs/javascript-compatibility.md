# Double-V branding and JavaScript compatibility

Updated October 18, 2026. Deliverable: `VOID-III.html`, application version 1.2.0. The existing frontend, standalone libcurl.js/Wisp transport, storage keys, sandbox, and host-tab presets are retained.

## Branding

`scripts/branding.mjs` draws an original two-path interlocking V. It uses flat caps, consistent strokes, a sharp outer point and separated overlapping strokes. The supplied watermarked raster is not bundled or edited. All application branding and the default host favicon use this geometry: purple for Void, muted lavender for Midnight and dark purple for Paper. Theme changes leave uploaded icons and official product presets untouched. `tests/branding.mjs` checks the actual favicon link and renders all variants at 16, 32, 64, 128 and 240 pixels; the gallery is `test-results/double-v-logo.png`.

## Confirmed Microsoft failure

The original URL was unavailable, so the public personal and work/school entry points were compared: `https://login.live.com/` and `https://login.microsoftonline.com/`. No account credentials were entered. Before/after comparison records omit authentication query values, cookies, tokens, response bodies and raw client configuration.

The earliest confirmed VOID III failure was HTML parsing. `DOMParser` parses with scripting disabled, making the descendants of `noscript` visible to the renderer. The renderer accidentally treated a Microsoft no-JavaScript fallback's refresh meta as an active navigation. The work/school page consequently went to `/jsdisabled`; the personal page also exposed a missing-link configuration error. The reference explicitly excludes inert fallback directives. VOID III now removes inert `noscript` content before processing refreshes, bases, scripts or resources. This reproduces scripting-enabled document behavior rather than bypassing a verification page. See the [HTML parsing specification](https://html.spec.whatwg.org/multipage/dynamic-markup-insertion.html#dom-domparser-parsefromstring) and [noscript behavior](https://html.spec.whatwg.org/multipage/scripting.html#the-noscript-element).

The personal Microsoft loader also discovers its configuration through `link[rel=preload][as=fetch][href]`. Removing `rel` broke that discovery. The renderer now preserves the metadata and its virtual URL while preventing an unproxied native hint request. Attribute-presence selectors recognize the virtual URL.

With these fixes Microsoft's JavaScript loads and runs far enough to request a top-level browsing context. VOID III now reports that requirement instead of repeatedly reloading the framed page or claiming that JavaScript is disabled. It preserves the real `top`/`self` relationship and sandbox permissions. **Microsoft sign-in is not verified or supported end to end by this change.** Neither proxied application produced a usable email-entry form in the comparison; the normal host browser did. The reference was inconclusive and also displayed non-UI source text in its rendered document. [Microsoft documents restrictions on interactive authentication inside iframes](https://learn.microsoft.com/en-us/entra/msal/javascript/browser/iframe-usage).

`test-results/microsoft-before.json` contains the baseline comparison, and `microsoft-verified.json` contains the final VOID III checks, sanitized redirect/resource events, script HTTP statuses, MIME types and remaining context errors. These are initialization checks, not an authenticated flow.

## General fixes

- AST rewriting handles sequence receivers, optional location access, shorthand properties and computed property keys. Parse failures retain the original source and report a bounded diagnostic.
- Dynamic DOM insertion remains synchronous: the script node is connected immediately, and approved transformed code is supplied asynchronously. Explicitly ordered external scripts retain execution order even if their responses arrive in reverse order. Nested and replacement insertion paths are covered.
- Module graphs share loaded dependencies, serialize competing graph updates, support cycles and process dependency batches concurrently. Common import-map exact/prefix/scoped mappings and bare dynamic imports resolve against the virtual document. Module responses require a JavaScript MIME type and permitted cross-origin response headers. Static async/defer execution stays with the browser.
- Per-document transformation caching reuses identical source/base/mode results. The cache is bounded to 64 entries and approximately 2 MiB and is discarded with the document; it is not a cross-site response cache.
- Navigation cancellation, frame tokens, opaque site origins, direct-network restrictions and existing cookie/storage isolation remain. No worker, DRM, passkey or authentication capability is fabricated.

The comparison used the reference's libcurl.js 0.7.4 and Wisp approach. Its relevant source sections cover inert refresh handling, LINK metadata, dynamic script preparation and AST rewriting. Its custom application code was not copied; it has no explicit reusable license. Third-party library licenses remain embedded.

## Diagnostics

Browser Metrics now contains recent script failures and an expandable response list. Entries distinguish HTTP rejection, MIME rejection, module resolution/loading, transformation parsing, CSP, runtime and unsupported-feature failures. Each document retains at most 30 diagnostics and 30 script response records. URLs omit user information, queries and fragments; raw exception text, source, response bodies, cookies and credentials are not recorded. Required document-script loading failures produce one concise notification. Async failures remain available in Metrics without preventing a partially usable page from rendering.

## Measurements

`tests/javascript-performance.mjs` compared three before and three after runs through the actual standalone proxy. Its controlled page inserts 18 identical location-heavy inline scripts. Median transformation CPU time fell from **58 ms to 12 ms** (about 79%); the updated runs each recorded 17 reused transformations. Median interaction completion fell from 139 ms to 102 ms. Initial document completion was effectively unchanged, 859 ms versus 853 ms. Initialization medians were 1,319 ms and 1,266 ms, which is too small a sample to claim a general startup improvement. These fixture measurements do not predict every site's loading speed. Raw samples are in `test-results/javascript-performance.json`.

## Verification and limits

The final regression run passed **174 checks across 15 suites**, recorded in `test-results/final-regression.json` with per-suite logs. It covers the existing unit, hosted browser/UI, overhaul, standalone, extra, portability, lifecycle, privacy, icon, proxy-refinement and tabs/settings/Paper suites, plus the new branding and JavaScript suites. `javascript-runtime.mjs` tests opaque-frame DOM execution with controlled responses; `javascript-compatibility.mjs` uses real HTTPS fixtures through Wisp from `file://`. The latter checks script order, metadata fetch, strict modules, dynamic imports, routing, failed HTTP/MIME responses and an authentic frame-context restriction. The existing standalone suites exercise XHR, frames, fonts, forms and WebSockets. One test initially matched both Metrics sections; its locator was corrected and all seven compatibility checks were rerun successfully.

The public Spotify browse shell rendered and its language selector opened an interactive language dialog. This remains **partially working**: presentation and IndexedDB APIs are rejected in the opaque sandbox, and authentication, complete catalogue loading, protected playback and DRM were not verified. `test-results/spotify-interaction.json` records that result without counting it as a fully functioning application.

The file remains self-contained for interface code, fonts, icons and networking libraries. External relay and destination access are still required. Native browser restrictions remain: complex location aliasing/eval, import-map mutation after resolution, credentialed cross-origin modules, workers/service workers, IndexedDB virtualization, streaming and origin-dependent authentication are incomplete or unsupported. This update does not promise general Microsoft authentication or DRM playback. New checks were run in Chromium. A WebKit test runtime is not installed, so Safari-specific JavaScript changes have not been retested.
