# VOID III Stage 3 — Website compatibility candidate

November 2–3, 2026 (America/Los_Angeles). Application version remains **1.3.4**.

**Status: ready for manual acceptance testing, not approved for promotion.** The output is `candidates/stage3/VOID-III.html`. The original release and Stage 1/2 candidates remain unchanged. No GitHub push was performed.

## A. Baseline and preservation

The authoritative source at the start of Stage 3 was the Stage 2 development source. It already included Stage 1's recovery/generation guards, bounded safe retries and scheduler, and Stage 2's relay selection, idle-only switching/testing, cancellation, cooldowns and diagnostics.

Before editing, the complete suite passed **324 tests, 0 failures, 0 skipped**. Log: `test-results/stage3/baseline-unit.log`.

A recoverable baseline is stored at `backups/stage3-baseline/project.tar.gz`. Its explicit source/artifact inventory excludes private key material. `backups/stage3-baseline/SHA256.txt` records:

- Original `VOID-III.html`: `749849fd30271ecd879cf4a51c10e506f9eca783404008eedf77161faccced35`
- Stage 1: `cb94ee7c796f3de56bad4efe1a6d35248b328e16b82f3b10ca91da2dfa6cce81`
- Stage 2: `a218162e2c3faa1736bc485c4f90310dc4eacf361940c935de181dd45167d968`
- Stage 3 baseline archive: `1c730a126080c2104c1cd0842169490a52ed700bd4b00daccf0b29cdecb27774`

No Git repository was initialized. The public interface, settings, Wisp management controls, appearance, scrolling, tabs, bookmarks, search, persisted preference keys, package manifests and build pipeline were not redesigned or changed.

### Existing architecture

- `standalone/connection.js`: the existing relay state machine, connection generations and recovery/management lock.
- `standalone/transport.js`: the same 12-slot request scheduler, navigation-scoped GET coalescing, bounded complete-response buffering, cookies, redirects, safe retry and cancellation.
- `standalone/renderer.js`: HTML parsing, stylesheet/resource conversion to embedded URLs, document/module maps and bounded transform cache.
- `standalone/javascript.js` and `script-policy.js`: Acorn transformations, module resolution/import maps, MIME checks and script diagnostics.
- `standalone/page-runtime.js`: opaque website-frame API bridge, DOM resources, fetch/XHR, virtual location/history, cookies/storage and WebSockets.
- `standalone/session.js`: existing website cookie jar and per-origin/per-tab storage snapshots.
- `standalone/proxy.js`: tab identity, navigation generations, frame/message validation and dispatch to the same transport.

The new `fetch.js` and `xhr.js` contain the existing runtime API responsibilities extracted into directly testable, self-contained functions. The renderer serializes those functions into its bootstrap; they are not external scripts or a new backend.

### Website baseline evidence

The Stage 3 request reports that the user manually verified Stage 2 startup, Wisp settings, Test All, manual switching and HTTPS browsing after switching. These are **user-reported baseline observations**, not tests executed by this agent.

Earlier permitted Stage 1 Opera observations are in `docs/stage1-browser-validation.md`. Neither those observations nor the Stage 2 unit results establish current modern-site compatibility. No new claims are made about Google, Bing, Brave, DuckDuckGo, Spotify, Microsoft sign-in, or media playback.

## B. Compatibility audit and priorities

### Confirmed defects, prioritized for this candidate

1. The CSS regular expressions matched resource-like text inside comments and quoted content, mishandled CSS escapes, and could remove SVG fragments.
2. HTML/runtime `srcset` processing discarded all but the first candidate. Naive comma splitting also broke data URLs. Dynamic poster assignments were not reliably loaded.
3. Reusing XHR retained request headers/response state. Timeouts fired `abort`, `loadend`, then `timeout`. Invalid JSON became a network error. Late replies and re-entrant callbacks could overwrite a newer request.
4. Resource bridge cancellations were registered only for fetch, so timed-out/abandoned resource consumers could continue waiting in the queue.
5. A local `location` binding anywhere in a script suppressed bare-location transformation everywhere else in that script.
6. Text decoding always assumed UTF-8. Malformed stylesheet/poster URLs could abort document rewriting, and embedded data/blob scripts/styles could be rejected as HTTP destinations.
7. Same-document Back/Forward changed the page URL without updating its renderer/cookie/resource context. History state cloning occurred after mutating the virtual URL.
8. HEAD fetch could construct a body. Request-object overrides lost generated body metadata in some cases. Redirect/same-origin modes were not carried through to transport.
9. Integrity attributes were discarded before verifying original bytes. Crossorigin declarations on scripts/styles were removed without reflecting their credential behavior.

These findings were reproducible through source execution and controlled fixtures. They are not inferred from a blocked public website.

### Missing capabilities retained as explicit limits

- Native service workers, workers with complete proxied dependency/runtime behavior, EventSource/SSE streaming, and origin-dependent IndexedDB.
- Full browser CSP/Fetch/CORS/preflight and cookie-policy fidelity; see security limits below.
- Fully synchronous dynamic inline-script execution; dynamically transformed code requires an asynchronous bridge round trip.
- General `eval`/Function rewriting, all CSSOM changes, dynamically changed base elements, every document.write/innerHTML script pattern, and cross-frame virtual navigation fidelity.
- JSON/CSS import attributes and every new JavaScript grammar extension. Unsupported module MIME types still fail rather than being executed as script.
- Full HTML encoding sniffing and quirks-mode reproduction. Common declared text encodings/BOMs are handled, but this remains an HTML document transformer.

### External restrictions and browser limits

Anti-bot challenges, HTTP 403/429 responses, robot policies, authentication restrictions, DRM, public relay outages and host-browser permissions are not automatically classified as renderer defects. No verification/rate-limit/DRM bypass was added. Clipboard, canvas/WebGL, media capabilities, opaque-frame APIs and embedded document policies still depend on the actual browser.

## C. Implemented fixes and coverage

### 1. CSS resource parsing and SVG fragments

Files: `resource-syntax.js`, `renderer.js`.

A small lexical scanner identifies real `url(...)` and `@import` resource tokens without rewriting comments or unrelated strings. It decodes quoted/unquoted CSS escapes and replaces only exact source spans. Import layer/supports/media suffixes, declarations, custom properties, animations and font-face content remain intact. Nested imports resolve against the final stylesheet URL and retain cycle/depth protection. Data, blob and local fragment references remain unchanged.

Asset download keys omit fragments, but returned embedded image/SVG URLs retain each caller's fragment. Two fragment references can share the same original bytes. Scripts/modules retain their own URL identities.

Tests cover comments/strings, escaped quotes/parentheses/hex values, malformed whitespace, nested/redirected imports, fonts, media conditions, cyclic imports, local/external SVG fragments, repeated rewriting and cancellation.

### 2. Responsive images and dynamic posters

Files: `resource-syntax.js`, `renderer.js`, `page-runtime.js`, `proxy.js`.

Srcset parsing preserves commas within data URLs and valid width/density descriptors. The original candidate list, sizes and picture media attributes are retained. Candidates are rewritten through the existing transport; the browser can select among the embedded candidates. Dynamic img/source srcset and video poster properties/attributes use the same bridge. Assignment generations prevent a late response from replacing a newer or removed attribute.

This preserves selection metadata, **not native network laziness**: the standalone data-URL strategy fetches candidates before handing them to the browser. It may fetch candidates the browser ultimately does not select. `loading` attributes remain intact, but this is not a bandwidth-saving lazy-loader implementation.

Tests cover data URL commas, descriptors, multiple candidates, relative URLs, partial failures, picture/sizes preservation, dynamic setters and stale replies.

### 3. XHR state and event reliability

Files: `xhr.js`, `page-runtime.js`, `renderer.js`.

Open resets request headers and response state; send-state checks reject invalid usage. Repeated header writes combine correctly. Generation checks isolate reused requests and re-entrant callbacks. Abort, timeout and network errors settle once, with the appropriate event before loadend. JSON parse failure yields a null JSON response and a normal load event. Binary/blob responses retain bytes and MIME types; responseText rejects non-text response types. HTTP errors remain HTTP responses. Native data/blob XHR support is retained and tested.

No synchronous XHR or invented upload/progress streaming was added. Native-style event ordering is tested with controlled responses, not claimed as complete XHR standards conformance.

### 4. Fetch/body/redirect correctness

Files: `fetch.js`, `page-runtime.js`, `renderer.js`, `transport.js`.

Native Request construction validates methods and preserves body/header combinations, including multipart boundaries, URL-encoded payloads and binary data. Abort signals are retained. HEAD responses have no body. Data/blob fetches remain native. The bridge carries redirect and same-origin modes to the existing transport. Error/manual redirect modes do not follow a redirect; manual responses expose an opaque redirect to page code. Same-origin mode blocks initial and redirected cross-origin targets before dispatch. No-cors opaque results use the actual virtual page origin, not a cross-origin base element.

Coalescing keys now distinguish request policies and maximum body sizes. The scheduler, retry limits, HTTP rejection handling, credential stripping on cross-origin redirects and unsafe-request non-replay remain unchanged. Existing Range headers, HTTP 206, Content-Range and exact binary bytes have regression coverage; no streaming claim is made.

### 5. Cancellable shared resources

Files: `resource-cache.js`, `renderer.js`, `proxy.js`, `page-runtime.js`.

Resource/CSS/srcset/script/module bridge jobs register request cancellation with the existing page context. Shared asset loads keep one promise with consumer references. Cancelling one consumer settles that caller without cancelling another consumer. Cancelling the last consumer aborts obsolete queued/network work and evicts the pending entry. Navigation abort still applies to all work. Private/no-store behavior, the 400-entry document resource cap and the existing module queue remain.

Late cancelled module replies cannot populate a newer document's module graph or script response records. No new request scheduler or background retry loop was introduced.

### 6. Scoped JavaScript location transformation

File: `javascript.js`.

Acorn scope/binding information now limits shadowing to the relevant function/block/catch/loop/import/class scope. A local location parameter no longer disables unrelated virtual-location references throughout the script. Ordinary object properties, strings, local bindings, static imports, dynamic imports and import.meta remain syntax-aware transformations.

Tests execute transformed programs with local parameters, destructuring, catches, loops and outer virtual location, alongside all existing optional/aliased-location tests. Arbitrary runtime-generated JavaScript remains outside this transform's guarantees.

### 7. HTML/resource resilience and encoding

Files: `resource-syntax.js`, `renderer.js`, `proxy.js`.

Text decoding recognizes declared response encodings and BOMs, common HTML charset metadata and CSS charset declarations, with the existing UTF-8 fallback for unsupported labels. Serialized HTML is marked UTF-8. Existing data/blob resources and mail/tel links are retained. Bad stylesheet/poster URLs no longer abort the entire page. Alternate stylesheet relations are recognized. The iframe sandbox and generated restrictive network CSP remain.

HTML fixtures exercise base URLs, links/forms/query fragments, lazy attributes, responsive images, nested-frame setup, script sequence/async/defer/module flags, JSON script data, refresh/noscript behavior and bootstrap assembly. These tests use a controlled DOM adapter over an already-installed HTML parser; they do not prove browser execution order or layout.

### 8. Integrity and cross-origin resource declarations

Files: `resource-policy.js`, `renderer.js`, `page-runtime.js`.

Supported SHA-256/384/512 integrity digests are checked against original response bytes before transformations. The strongest supported digest must match. Integrity failure prevents execution/publication; it does not trigger relay rotation. The native integrity attribute is removed only after successful verification because rewritten bytes differ. Data/blob resources left unmodified retain their native integrity check.

Crossorigin declarations on external scripts/styles are preserved and translated into the original request credential/CORS checks. Module roots with declared integrity are checked even if a graph entry already exists. This adds verification; it does not relax the existing sandbox.

Tests cover mismatches, strongest-algorithm selection, cache safety, module reuse, credentialed/wildcard CORS rejection, HTML removal of rejected scripts and dynamic metadata propagation.

### 9. History and diagnostics

Files: `proxy.js`, `page-runtime.js`, `renderer.js`.

Same-document traversal updates renderer URL/base state while keeping frame identity. Explicit base elements remain fixed. State cloning must succeed before history mutates. Resource errors retain meaningful categories such as HTTP, CORS, integrity, timeout/cancellation or resource failure; they are not relabelled as relay failures. Existing bounded 30-entry script diagnostics are reused. No new diagnostic UI or raw script/body/cookie logging was added.

## D. Automated results

Final complete suite: **391 passed, 0 failed, 0 skipped**; **67 new tests** over the 324-test baseline. Log: `test-results/stage3/full-unit.log`.

New focused suites:

- `stage3-resources.test.mjs`: syntax, encodings, integrity/CORS, modules/location, sharing/cancellation and bounded diagnostics.
- `stage3-http.test.mjs`: fetch bodies/modes, XHR lifecycle, redirects, strict same-origin requests and partial binary responses.
- `stage3-html.test.mjs`: controlled document rewriting and bootstrap composition.
- `stage3-runtime.test.mjs`: execution of the actual serialized page runtime in a VM with a controlled DOM/message bridge.
- Additions to `proxy-recovery.test.mjs`: same-document context synchronization and cancellation of a queued frame resource.

The runtime VM also initializes a bootstrap produced by the **minified bundled renderer**, checking that serialized helpers remain self-contained after bundling. The existing optional browser runtime test was updated only to inject its required bootstrap helpers; its assertions were not removed and it was not run.

All existing Stage 1/2 unit tests still pass, including recovery, generations, native-session cleanup, safe retries, POST non-replay, relay testing/switching, idle/WebSocket guards, state preservation and storage. No existing test was deleted or weakened.

`test-results/stage3/baseline-comparison.json` executes old/current source against the same controlled examples:

- Spurious CSS requests from one comment/string fixture: **2 → 0**; string text now remains intact.
- Two SVG fragment references: **2 → 1** download calls; both fragment identifiers now retained.
- Invalid JSON XHR: `error, loadend` → `load, loadend` with null JSON response.
- Timed-out XHR: `abort, loadend, timeout` → `timeout, loadend`.

These are deterministic code-path comparisons, **not live-network timings or website benchmarks**. Proxy initialization, relay latency, first paint and interactivity were not newly measured.

## E. Browser verification and acceptance checklist

**No Stage 3 real-browser test was performed.** The earlier local-file Browser Use rejection explicitly prohibited alternate-route workarounds. This restriction was respected: no localhost substitution, alternate browser surface, Playwright/CDP or other route was used to evade it. Automated VM/DOM/network fixtures are simulated evidence only.

Use separate disposable profiles/windows for a permitted manual comparison. Open these exact files without replacing any release:

- Stage 2: `candidates/stage2/VOID-III.html`
- Stage 3: `candidates/stage3/VOID-III.html`

1. Compare startup, real Wisp connection, Advanced settings, Test All, cancellation and a manual switch followed by HTTPS browsing. Require successful content, not just Ready text.
2. Load `https://example.com/` in both, follow its link/redirect, then exercise Back/Forward, Reload, two internal tabs and independent page state.
3. On a public HTTPS fixture you control, include relative/redirected CSS, nested imports, fonts, SVG fragments, picture/srcset and lazy images. Compare visible assets/layout at several viewport widths. Check computed styles and failed requests, not HTTP status alone.
4. Exercise classic parser-order scripts, async/defer, module cycles/static/dynamic imports, dynamically inserted scripts and controls. Verify visible script-produced changes. Check runtime console errors.
5. Exercise JSON fetch, reused XHR, abort/timeout, multipart file upload and binary responses. Verify server-side receipt exactly once for POST, correct content type and exact body bytes. No real account credentials are needed.
6. Test same-origin cookies/session/local storage, a redirect and SPA push/replaceState followed by Back/Forward. Compare current URL, resource base, visible state and internal tab identity.
7. Test ordinary images, a small non-DRM media asset and an explicit byte-range endpoint. Do not count buffered playback as streaming support.
8. Navigate away during resource/module loads, close a tab and simulate an offline/reconnect cycle. Verify no old content replaces the new page, no indefinite loading and no duplicated unsafe submission.
9. Compare settings search, Quick Access, bookmarks, appearance, mouse/trackpad behavior and both scrolling toggles. They are unchanged in source, but physical interaction is not validated here.
10. Record the browser/version, relay, URLs, console/resource failures, visible outcome and whether each test is working, partial, an implementation failure, an external restriction, unsupported or inconclusive. Block promotion on a previously working regression.

## F. Performance and security review

No new runtime dependency, scheduler, relay list, connection state machine, polling process or UI update loop was introduced. libcurl.js/WASM remain pinned. Existing 12-slot scheduling, 64 MiB per-response ceiling, 400 resource entries, 250-module graph ceiling, 2 MiB/64-entry transform cache and bounded diagnostics remain. Cache limits are not a guarantee of a small total page memory footprint: data URLs and rewritten graphs still buffer complete resources.

Measured improvements are limited to eliminating the confirmed unnecessary CSS calls and sharing fragment-identical downloads. Correct srcset support can increase resource requests compared with the old incorrect first-image-only behavior. No overall speedup is claimed without browser profiling.

The iframe sandbox still omits allow-same-origin and top-navigation permissions. The bridge still validates context token and source window; Stage 2 relay controls remain unavailable to page messages. The restrictive generated CSP and host-network separation remain. SRI checks and stricter request modes add safeguards. No credential/request body logging, DRM bypass, origin spoofing privilege or access-denial retry was added.

This remains a synthetic standalone proxy, **not a complete browser security/origin implementation**. The existing jar does not implement full Public Suffix List, SameSite or partitioned-cookie policy. The source/data-URL frame/resource bridge, cross-origin frame interactions and API emulation do not offer all native browser-origin guarantees. These inherited limitations are not solved by passing this stage's tests and require separate work before treating it as a general-purpose authenticated browser. Existing cookie/storage code was deliberately preserved rather than replaced with an unverified security model.

## G. Known compatibility gaps

- Actual browser module evaluation/import-map behavior, cross-browser file storage, public-site rendering and image/font/media decoding remain unverified for this candidate.
- WebSocket support remains the existing bridge; it is not silently replayed after reconnect and does not become full native WebSocket conformance through these changes.
- Workers/service workers, reliable origin-based IndexedDB, SSE/live streaming, synchronous XHR and some secure-context APIs remain unavailable or incomplete.
- Media resources are buffered with the existing ceiling. Range transport is preserved, but native continuous media streaming/MSE/DRM are not newly implemented or verified.
- Nested external frame conversion remains depth-limited and virtual frame navigation is incomplete. Inline srcdoc/document.write and dynamic CSSOM/base changes have not been generalized.
- HTTP CSP transformation, complete Fetch response filtering/preflight policy and complete cookie rules remain incomplete. Redirect/encoding/XHR fixes are focused, not standards-complete emulations.
- Physical scrolling behavior remains the Stage 2 behavior, including its existing touchpad warning.

## H. Packaging, release status and recovery

Build with:

`npm run build:standalone -- --output candidates/stage3/VOID-III.html`

Then run:

`node tests/stage3-artifact.mjs`

The packaging report `test-results/stage3/verification.json` records exact candidate size/hash, inline-module validation, pinned WASM validation, source/archive consistency, unchanged protected releases/UI/relay code and dependency checks. It does not claim that file:// browser execution has occurred.

The candidate contains the complete frontend and networking code in one HTML file. External Wisp infrastructure is still necessary for browsing. No promotion or upload is automatic.

To roll back source work, first save newer edits and extract the baseline archive into a separate directory. Compare `test-results/stage3/source-changes.json` and restore only the Stage 3 changes you intend to abandon. Do not extract over unrelated work, erase saved browser data, or run the build without an explicit candidate output path.

Standards consulted for implementation details: [HTML srcset parsing](https://html.spec.whatwg.org/multipage/images.html#parsing-a-srcset-attribute), [XMLHttpRequest](https://xhr.spec.whatwg.org/), and [Subresource Integrity](https://www.w3.org/TR/sri/). No standards document implementation was copied.
