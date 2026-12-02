# Stage 4 — Security, performance and session stability

Date: November 4, 2026. Version: 1.3.4 (unchanged).
Candidate: `candidates/stage4/VOID-III.html`.
Status: prepared for manual browser acceptance; not promoted or uploaded.

## A. Baseline and preservation

The current modular source was verified against the Stage 3 embedded source before editing. The baseline suite passed **391 tests, 0 failures, 0 skipped**. `node tests/stage3-artifact.mjs` also passed before Stage 4 changes. The user's six successful Stage 3 browser categories are accepted as user-reported baseline evidence, not agent browser verification.

Recoverable backup: `backups/stage4-baseline/project.tar.gz`. Checksums: `backups/stage4-baseline/SHA256.txt`.

Protected SHA-256 values:

- Original `VOID-III.html`: `749849fd30271ecd879cf4a51c10e506f9eca783404008eedf77161faccced35`
- Stage 1: `cb94ee7c796f3de56bad4efe1a6d35248b328e16b82f3b10ca91da2dfa6cce81`
- Stage 2: `a218162e2c3faa1736bc485c4f90310dc4eacf361940c935de181dd45167d968`
- Stage 3: `75f05df75564df845d2b162d46d22e5ebedbeef158bebb88b5670e964a916195`
- Baseline archive: `97e135cd4ca028ec525ec5c13e4674d4f15692d0f7ee31f542f58ba46b344588`

The Stage 4 verifier records the final candidate's hash and size in `test-results/stage4/verification.json`, checks all five protected hashes, compares embedded source to the working source, and confirms that the UI shell and application CSS match Stage 3. It also verifies that every pre-existing test remains byte-identical. No repository was initialized and no Git operations were performed.

The connection state machine, Wisp implementation, WASM, scheduler concurrency and retry policy, UI source, settings, scrolling, assets, dependency manifests, and existing build script remain unchanged. The modifications are in the existing standalone proxy and new small policy helpers. The only new bundled data dependency is a licensed Public Suffix List snapshot; it requires no network at runtime.

## B. Security findings and boundaries

### Trust boundaries

1. The host UI owns preferences, tabs, bookmarks, relay configuration and persisted site data. Its commands are separate from website messages.
2. Website documents run in opaque sandboxed iframes (`allow-scripts allow-forms allow-downloads`, without `allow-same-origin` or top-navigation permission). Their runtime and messages are untrusted. Tokens identify contexts; they are not secrets from the website in that context.
3. The host bridge checks frame identity, active page identity, document generation, cancellation and message schema before invoking limited web operations. Child frames establish their identity with an initial `ready` message and the expected parent window.
4. The renderer returns rewritten source/data URLs to the website runtime. This makes returned resource bytes readable by the requesting website, including embedded document bootstraps. That boundary required explicit safeguards.
5. The transport owns HTTP headers, cookie selection, TLS validation, redirects and Wisp connections. Website messages cannot select relays, alter limits, set priorities or provide host source/origin values. Trusted policy callbacks run within the existing request operation; no second scheduler or connection manager was added.
6. The relay carries destination traffic. Operators control availability and can observe transport/destination metadata. The existing destination TLS checks remain enabled. This work does not make a public relay a trusted or private network.
7. Storage is keyed by exact virtual origin, with session storage additionally keyed by internal tab. Cookies have domain/path rules. Custom relay labels and diagnostic exports remain behind the existing trusted UI, bounded and escaped/redacted by Stage 2 code.

### Confirmed source-level vulnerabilities (prioritized)

These were reproduced against the preserved Stage 3 source with controlled fixtures, not against accounts or live websites. See `baseline-reproductions.json` and `candidate-reproductions.json` under `test-results/stage4/`.

- **P1 — Cross-origin embedded document storage disclosure.** A website could request another origin as a document resource and receive a readable data URL containing that origin's local storage and page-visible cookie snapshot. The baseline reproduction returned the fixture secret. The candidate rejects foreign document resources before transport and refuses foreign redirects. Same-origin embedded documents remain supported. Top-level cross-origin navigation remains supported.
- **P1 — Public-suffix cookie injection.** `Domain=co.uk` or a private suffix such as `github.io` could spread a cookie between unrelated virtual sites. The baseline reproduction demonstrated sibling-site exposure. Cookie domain assignment now uses bundled exact, wildcard, exception, private and IDN-normalized suffix rules.
- **P1 — Insecure Secure-cookie overwrite.** An HTTP response could overwrite/delete an existing Secure cookie by omitting the Secure attribute. The baseline reproduction replaced the secure value. The candidate blocks insecure overwriting, deletion and matching path shadowing.

All three baseline reproduction conditions are false in the candidate. This does not establish complete browser-origin isolation.

### Defense in depth and tested policy gaps

- Website messages previously spread arbitrary transport options and could overwrite a pending controller by reusing a request ID. Allowlisted options, strict metadata checks, generation/source checks and unique pending IDs now prevent this. Tests exercise actual host bridge code, including cross-tab cancellation attempts and unauthorized relay commands.
- Cross-origin Fetch previously checked only the final response after sending the request. Unsafe methods/headers now require a successful preflight before transmission, and every response hop is checked before following its redirect. Responses expose only allowed headers. Opaque and manual-redirect responses are filtered in the privileged bridge itself; bypassing the Fetch wrapper cannot recover their body, status or URL.
- Passive foreign assets previously used ambient cookies while returning readable data URLs. They now use same-origin credentials by default (or explicitly omit credentials). Explicit CORS resources can use credentials only with the required response permission. This may affect cookie-dependent third-party images/scripts/styles.
- HTTP form navigation accepts ordinary GET/POST form payloads, not arbitrary API methods or JSON/header injection. Fetch/XHR remains the supported path for API requests with the corresponding CORS checks.
- New finite limits protect queue growth, pending bridge requests, child contexts, CSS/srcset expansion, preflight cache, rate-limit records and website sockets. Existing concurrency, response, module, transform and recovery limits remain in place.
- Cookie control characters, oversized pairs and invalid `__Host-`/`__Secure-` assignments are rejected. HttpOnly protections remain. Stored records are validated in memory without resetting valid user data. Site storage accepts bounded string maps; prototype-like tab/key names do not share other tabs' storage.

### Architectural and browser limitations, not claimed fixed

- This remains a synthetic proxy, not a native origin implementation. Passive anonymous cross-origin resource bytes remain readable as data URLs. CORS/preflight logic covers the supported Fetch/resource paths; it is not a claim of complete Fetch specification compliance.
- SameSite, partitioned cookies, modern browser anti-tracking, full cookie eviction semantics and all storage-quota events are not implemented. The bundled suffix snapshot is finite and must be updated through a reviewed build.
- Runtime code shares a JavaScript realm with website scripts. It cannot make its wrappers, metadata or page-reported performance trustworthy. The existing configured-shortcut bridge authenticates the frame, not a human keypress; a hostile page can forge a configured action. No direct settings/bookmark read/write or relay management operation is exposed.
- Generated CSP and sandbox boundaries remain; source rewriting is not a general JavaScript security membrane. Runtime-generated code, workers, service workers, nested cross-origin documents, some authentication, DRM and streaming behavior remain limited.
- Hostname filtering is not DNS-resolution-level private-address verification. Relay-side DNS policy/rebinding and the security of upstream WASM/native libraries were not independently verified.
- Website JavaScript can still consume CPU or flood messages. Bounds reduce application retention/amplification; they cannot guarantee denial-of-service resistance in the shared browser process.
- Popups, downloads, clipboard permission, filesystem storage behavior, browser file access and tab closing remain browser-enforced restrictions. No bypass was attempted. Hypothetical browser sandbox escapes or upstream zero-days were not represented as demonstrated vulnerabilities.

## C. Implemented changes and regression coverage

- `standalone/bridge-policy.js`, `standalone/proxy.js`: bounded payload schema, request-option allowlist, explicit active page/document/source checks, child handshake, duplicate/cancellation ownership, stale reply protection, restricted form options and metadata. Covered by `stage4-bridge.test.mjs` and `stage4-security.test.mjs`.
- `standalone/cors-policy.js`, `standalone/transport.js`, `standalone/fetch.js`: credential-aware preflight, per-hop CORS checks, exposed-header filtering and privileged opaque responses. Preflights use the same active operation and connection manager, are cancellable, and cache only successful permission checks. CORS rejection settles even when response cancellation stalls. Covered by `stage4-network.test.mjs`, bridge tests and preserved Stage 3 HTTP tests.
- `standalone/cookie-policy.js`, `standalone/session.js`: domain boundaries, secure overwrite/prefix checks, invalid-record filtering, validated exact-origin string stores and null-prototype session dictionaries. Covered by security tests and existing session/recovery tests.
- `standalone/public-suffix-rules.js`, `scripts/public-suffix.mjs`, `licenses/standalone/public-suffix-list*`: reproducible offline generation from the official 2026-10-31 snapshot (10,396 rules). Original data and MPL-2.0 notices are bundled in the source download and existing license information. The generator does not download anything.
- `standalone/renderer.js`: foreign document refusal, anonymous passive assets, per-context cancellation, finite expansion, and explicit graph/socket/request cleanup at navigation start, failure, timeout and close. Failed embedded rewrites release their contexts. Same-origin iframe rendering remains covered in the controlled DOM fixture.
- `standalone/resource-cache.js`: document-owned transform maps/counters now remain shared through cancellable resource scopes. Previously `??=` and assignments created short-lived scope-local caches. Output is unchanged; existing 64-entry/2 MiB limits remain.
- `standalone/page-runtime.js`: finite pending map and an immediate `ready` handshake before resource work, preserving initialization of legitimate child frames with the stricter host binding.

### Bounds and compatibility rationale

- Queue: 2,048 waiting operations; bridge/runtime: 2,048 pending requests per context. These were previously unbounded. The limits allow well beyond the existing 400-entry document resource cache rather than restricting ordinary pages to a few hundred elements.
- Active handlers remain 12, with the existing priority reservation; responses remain capped at 64 MiB; module graphs remain 250; transforms remain 64 entries/2 MiB; nested depth remains 5; redirects remain 12; retries remain one safe GET/HEAD replay.
- Child contexts: 128 per internal page; website sockets: existing 16 per context plus 128 overall, including native sessions still closing. Detached child contexts are not individually reclaimed on DOM removal; this cap bounds them until navigation/close.
- CSS URL/import tokens: 4,096 per stylesheet; srcset: 128 candidates per attribute. Limits reject pathological expansion instead of silently dropping normal candidates. Existing cyclic import/depth safeguards remain.
- Preflight cache: 128 entries per context, at most 300 seconds; rate-limit cache: 256 origins with expired entries pruned; same-document history message growth: 2,000 entries and 2 MiB per state. Diagnostic history remains 30.
- Cookies retain the 3,000 count limit and gain a 4 KiB name/value bound. Storage retains roughly 2 million characters per origin, adds 10,000 keys and at most 1,000 newly accumulated origins per store. Valid pre-existing stores are retained. Aggregate storage still depends on browser quotas; this is not unlimited safe storage.

## D. Reproducible performance measurements

Controlled Node v22.13.0 on macOS arm64; two warmups and seven measured iterations per workload. Same fixtures and pinned parser versions before/after. No live network, Wisp, layout, paint or browser scheduler was measured.

Commands (after extracting the baseline source to a temporary directory):

```sh
node --expose-gc tests/stage4-benchmark.mjs /tmp/void-stage4-baseline baseline
node --expose-gc tests/stage4-benchmark.mjs . candidate
```

Median duration and request count per measured iteration:

- Static HTML, 12 rewrites: **1.920 → 1.529 ms**; no resource requests.
- CSS-heavy, 12 rewrites / 80 selectors: **8.977 → 8.069 ms**; 20 resource requests in both.
- JavaScript-heavy, 40 repetitions of a script with 200 functions: **43.891 → 3.231 ms**; transform hits **0 → 39**, no network requests. This is a **92.6% reduction for this repeated-script fixture only**. The removed repeated parsing is the demonstrated optimization.
- Image-heavy, 160 references / 40 unique assets: **1.952 → 1.923 ms**; 40 resource requests in both.
- Dynamic API, 120 JSON POST wrapper exchanges: **5.478 → 4.389 ms**; 120 simulated bridge exchanges, zero actual network requests.

Small timing differences outside the repeated-script case are treated as noise, not claimed optimizations. Full min/max and samples are in `baseline-benchmark.json` and `candidate-benchmark.json`.

Heap observations are allocations sampled after each workload and heap deltas after explicit GC with the fixture object still referenced; they are **not peak memory, a browser heap profile, or proof of leak absence**. Median sampled allocation deltas (baseline → candidate): static 1,454,072 → 1,470,416 bytes; CSS 3,951,992 → 4,023,992; JavaScript 4,177,432 → 1,303,360; images 1,356,736 → 1,800,952; dynamic API 3,611,280 → 3,623,464. New context/controller ownership has a modest allocation cost. Every workload ended with zero registered renderer contexts. Median close cleanup ranged 0.067–0.130 ms before and 0.076–0.120 ms after; no meaningful general close-speed improvement is claimed.

Proxy initialization, real Wisp handshake, real TLS validation, first visible content, total browser load time and actual browser peak/retained memory remain unmeasured in Stage 4.

## E. Finite stability testing and memory ownership

`tests/stage4-stress.test.mjs` runs nine scenarios with explicit 10–15 second test timeouts. Results are in `test-results/stage4/stress.json`. All completed with zero unexpected failures:

- 60 navigation/history cycles: 180 tabs created/closed; 720 navigation/traversal operations.
- 30 rapid navigation replacements with late old responses.
- Six cancellation storms: 768 frame consumers cancelled and settled.
- Four 12-tab waves: 48 tabs, 960 resources, including 192 expected HTTP failures.
- Ten offline/recovery cycles, ten idle relay tests and ten relay switches; one WASM initialization; diagnostic history stayed at or below 30.
- Twelve forced transport failures across POST/PATCH/PUT/DELETE; each unsafe request sent exactly once.
- 100 website WebSockets created/closed; native session guards and callbacks released in the controlled adapter.
- 50 Fetch, 50 XHR and 50 cancelled Fetch operations through the actual serialized runtime in a VM.
- 200 preference updates using existing state/migration logic.

Additional boundary tests cover the 2,048-item queue, 2,048-item frame pending map, expansion limits, cross-tab cancellation and malformed responses. Existing Stage 1/2 tests cover cooldowns, selected-relay behavior, Test All, cancelled health checks, idle guards, stale generations and safe/non-safe replay.

The confirmed retention path was `renderer.contexts → obsolete document → resource/module/transform maps`, retained after failed replacement navigation. Native website socket callbacks could also capture their retired context while a session was closing. Cleanup now explicitly aborts owned work, clears maps/callbacks and removes contexts, while preserving the native-session reservation until libcurl actually cleans up. Tests verify live resource-map/lease/queue counts, not guesses from high process memory. In-browser GC, native WASM allocations and hours-long real browsing remain unverified.

## F. Automated tests and packaging checks

- Baseline: **391 pass / 0 fail / 0 skipped**.
- Final complete `npm test`: **450 pass / 0 fail / 0 skipped**.
- **59 new tests**: 26 security/resource tests, 11 bridge tests, 13 network/CORS tests, nine stress scenarios. No original test was deleted, changed, skipped or weakened.
- Source-level reproduction: baseline exposes all three demonstrated defects; candidate rejects all three paths.
- Before/after benchmark scripts executed as described above.
- `npm run build:standalone -- --output candidates/stage4/VOID-III.html` generates only the new candidate.
- `node tests/stage4-artifact.mjs` checks protected artifacts, embedded module parsing, the exact pinned valid WASM, source archive consistency, license data, unchanged UI/CSS and no new external runtime assets. Its machine-readable result contains the final checksum and inventory.

Initial development test failures were resolved before the final run: compatibility with the existing history object's lifetime; optional resource-metadata validation; cleanup of a failed new render; and test fixtures that mistakenly counted startup health requests or used display labels as internal theme IDs. Existing assertions remained intact.

## G. Browser verification and manual acceptance

**No new real-browser validation was performed.** The existing local-file browser access restriction remains binding. No localhost, alternate browser, native UI or automation workaround was attempted. Node VM, DOM fixtures, fake WebSockets and simulated HTTP responses are not browser or public Wisp evidence. UI/scroller source and compiled CSS equality establish preservation of code, not a claim of executed interaction tests.

Safe manual comparison:

1. Keep root and all candidates in their current separate folders. Use separate temporary browser profiles if possible so Stage 3 and Stage 4 cannot share test data. Do not import sensitive accounts or production sessions for security testing.
2. Open `candidates/stage3/VOID-III.html` and `candidates/stage4/VOID-III.html` directly through `file://` in Chromium/Opera. Confirm version, Home, Settings and actual Wisp CONNECTED state after HTTPS validation.
3. In both, test `https://example.com/`, Wikipedia, one representative JavaScript-heavy site, links, redirects, Back/Forward, reload, three independent tabs and repeated close/reopen. Record visible content, console errors and failed resource URLs/statuses rather than HTTP 200 alone.
4. Exercise a controlled same-origin cookie/local/session-storage page across two internal tabs, and a controlled same-origin iframe. Confirm intended sharing/isolation and that HttpOnly cookies are unavailable to page code. Check a CORS-enabled dynamic API. Foreign iframe refusal is an intentional security difference; record affected real websites.
5. In Advanced, Test All, switch relays only when idle, verify selected-server/fallback behavior, disconnect/reconnect the network and retry a safe request. Confirm unsafe forms are not duplicated. Do not load-test public relays.
6. Exercise appearance/themes, custom scrolling, mouse/trackpad, bookmarks, Quick Access and persistence. These were intentionally not redesigned.
7. Repeat navigation/tab closure for 10–15 minutes and inspect application/browser diagnostics. Compare responsiveness and lingering connections. Retain logs without cookies, tokens or request bodies.

A site that previously depended on cross-origin frame bootstraps, third-party credentialed passive assets or unapproved API requests may now fail explicitly. Do not call it a successful zero-regression acceptance until the affected use cases have been checked and the security tradeoff accepted.

## H. Remaining limitations

The architectural limits in section B still apply. Authentication, DRM, streaming, workers and some browser APIs remain constrained by the standalone model. A hostile page can attack its own runtime/CPU; this is not a browser sandbox replacement. Persisted cookies/storage depend on browser filesystem-origin policies. Cross-origin security is narrower and testable but not complete native compliance. The public-suffix snapshot can age. Browser clipboard/popup/file restrictions were not bypassed. No browser-specific performance, live service availability, CAPTCHA/rate-limit success or memory-leak elimination is claimed.

Primary references used for the policy review: [WHATWG Fetch / CORS](https://fetch.spec.whatwg.org/#http-cors-protocol), [HTTP cookies](https://www.rfc-editor.org/rfc/rfc6265), and the [official Public Suffix List](https://publicsuffix.org/list/). Local license notices identify the exact bundled data snapshot. These references informed narrow safeguards; they do not certify this implementation.

## I. Release status

**Ready for manual acceptance, not approved for promotion.** The candidate passes the automated source, security, stress and artifact checks. The original release and all earlier candidates are preserved. Real-browser compatibility and long-session behavior require the manual comparison above. No GitHub push or replacement was performed. Stage 5 Wisp-list readability work remains deferred.
