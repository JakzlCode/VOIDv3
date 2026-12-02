# VOID III Stage 1 — reliability candidate

Date: November 1, 2026. Version remains 1.3.4.

**Release status: not approved for replacement of the current working file.** The root `VOID-III.html` is preserved byte for byte. Updated source is implemented, and the candidate build is `candidates/stage1/VOID-III.html`. Passing the controlled tests does not establish zero browser regressions.

**Later browser validation:** Opera GX subsequently opened both files through `file://` and loaded actual HTTPS content; the candidate also completed its live Wisp/HTTPS startup check. Further browser testing was blocked by the isolated browser's local-file policy. See [the browser validation record](stage1-browser-validation.md) for observed results, remaining gaps and exact manual steps. Browser-unverified statements below describe the earlier build/test phase, not these later limited observations.

## A. Original proxy architecture

The standalone build substitutes `standalone/proxy.js` for the hosted frontend adapter. `StandaloneProxy.navigate` validates a destination and gives each navigation an AbortController. `Transport.fetch` maintains a priority queue with 12 active handlers, reserving two slots from low-priority resources. Its HTTPSession uses the embedded libcurl.js 0.7.4/WASM and a public Wisp WebSocket relay. Responses are buffered (64 MB maximum), redirects handled manually, and cookies managed by the separate persisted SiteSession jar.

The renderer rewrites HTML, CSS, classic scripts and modules, embeds resources, and renders opaque sandboxed frames. Page fetch/XHR/WebSocket requests are bridged back to the transport. Closing or replacing a navigation aborts its resources. Navigation/history, renderer response fields, sandbox policy, WASM, cookie storage keys and all unrelated UI features are retained.

Verified configured endpoints, in their original order:

1. `wss://wisp.mercurywork.shop/`
2. `wss://anura.pro/`
3. `wss://wisp.terbiumon.top/wisp/`
4. `wss://mages.io/wisp/`
5. `wss://motor-cycle-part.org/wisp/`

Current availability, operator independence and trustworthiness were **not** tested. No endpoints were added. libcurl's endpoint is global, so HTTPS validation remains sequential; competing candidate sessions would be unsafe. There is no background polling or relay rotation during successful browsing.

Build: `npm run build:standalone`; optional `-- --output candidates/stage1/VOID-III.html` builds a candidate without replacing the release. No new runtime or package dependency was introduced.

## B. Confirmed reliability problems

Baseline fault injection (`test-results/stage1/baseline-faults.json`) reproduced:

- Recovery accepted a WebSocket handshake without making an outbound HTTP check. A broken HTTP path was reported as recovered.
- All replacement failures were swallowed; `recover()` resolved even with no usable replacement.
- A recovery-needed flag only ran when every active job ended, while the scheduler kept sending new work to that connection.

Pinned-library fault injection additionally reproduced an interval polling a freed session after abort/close, and a cancelled POST entering native request allocation after delayed body preparation.

Source inspection also showed no explicit unavailable state, no online recovery lifecycle, and reliance on the underlying fetch implementation honoring its abort signal. The existing Settings diagnostic action was disabled after startup failed. These are source/test findings, not claims that all reported real-site problems share this cause.

## C. Changes implemented

`standalone/connection.js` now owns DISCONNECTED, CONNECTING, CONNECTED, DEGRADED, RECOVERING and UNAVAILABLE transitions. A single operation coordinates initialization/recovery. Generation-scoped cancellation stops retired work; stale probe results cannot activate a connection. Candidate sessions are only published after a bounded HTTPS check. The old endpoint's Wisp close event must finish before that URL can be reused, avoiding the pinned library's URL-keyed cache deletion race.

A failed destination request is checked against the current relay before it is penalized. Explicit HTTP rejection responses, destination TLS errors and an inconclusive slow control destination do not cause rotation. A known Wisp disconnect, protocol stall, or failed independent outbound check can retire the generation and select another eligible relay. Normal HTTP 403/404/429/500 responses are returned as before. Retry-After remains honored, including when the body subsequently stalls.

Safe GET/HEAD requests get at most one replay; requests that may change remote state are never automatically replayed. Their errors explain that completion may be uncertain. Recovery does not recreate website WebSockets or resume partial downloads transparently. Existing website code must reopen such connections.

The scheduler, limits and response shape remain. Queue waiting is bounded to 45 seconds; executing requests retain the 25-second budget, including retries/recovery waiting. Abort-aware settlement covers fetch and body reads even if an adapter ignores cancellation. Header-time cookie processing is preserved. Failed, timed-out, closed-tab and obsolete-navigation requests release their slots.

Relay validation uses the existing example.com HTTPS target, with a 2.5-second WebSocket check, 6.5-second HTTP check and a 45-second overall connection-cycle cap. Per-relay exponential cooldowns and a bounded global retry gate include jitter. Successful browsing for 30 seconds clears the cycle backoff. No timer repeatedly reconnects: demand, an online/visible event or the existing Test connection action starts another eligible attempt. Manual diagnostic retries can bypass cooldown once per user action.

The adapter clears the pinned HTTP session polling interval when retiring it, preserving abort → queued request removal → native close ordering. A guarded allocation entry point prevents cancelled or retired requests from starting after asynchronous body preparation. The third-party library and WASM binaries are unchanged; the guard is specific to the pinned 0.7.4 API and must be retested before an upgrade.

Diagnostics retain at most 30 state/failure events plus the five relay health records. They contain relay identifiers and error categories, not request bodies, tokens, cookies or browsing URLs. Existing request sample behavior was left unchanged. The existing status indicator reflects connection state; Test connection can recover a failed startup. No dashboard or visual redesign was added.

## D. Proxy regression results

Before: **223/223 existing Node tests passed**. After: **278/278 Node tests passed**; see `test-results/stage1/final-unit.log` and `test-results/stage1/verification.json` for build checks. One old test requiring the defective handshake-only recovery behavior was replaced with full recovery coverage, rather than retained as a requirement.

| Feature | Before | After | Regression? |
|---|---|---|---|
| Live proxy initialization / Wisp / HTTPS browsing | Not testable | Not testable | Unknown |
| Normal request shape, headers, redirects, cookies | Existing Node tests passed | Existing tests and controlled proxy integration passed | No in tested cases |
| CSS/JavaScript/image resource conversion | Existing rewrite tests passed; browser paint unverified | Actual resource rewriters passed against controlled HTTP responses | Browser result unknown |
| Navigation and address normalization | Existing Node tests passed | Existing tests plus controlled back/forward, independent tabs and stale navigation tests passed | No in tested cases |
| WebSocket-open but HTTP-unusable recovery | Controlled reproduction failed | Controlled failover passed | Fixed in tested case |
| Total relay failure settlement | Controlled reproduction failed | All waiting requests reject; later recovery succeeds | Fixed in tested case |
| Queue pauses during coordinated recovery | Controlled reproduction failed | Controlled simultaneous-failure test passed | Fixed in tested case |
| Cookie/local/session persistence across failover | Cookie tests passed; combined failover case unverified | Controlled integration preserves jar and state without reloading tabs | No in tested case |
| Settings, bookmarks, logo, scrolling logic | Existing Node tests passed | Existing tests pass; source outside connection-status/diagnostic integration unchanged | No in tested cases |
| file:// startup, visual rendering, actual browser interaction | Not testable | Not testable | Unknown |

The proxy integration harness uses fake frame objects and an explicitly stubbed HTML renderer for navigation tests. It does **not** claim HTML painting or execution of embedded scripts in a real browser. Its CSS, JavaScript, module, and binary resource tests run the actual resource rewriting code against mock responses.

## E. Failover test results

`tests/relay-reliability.test.mjs` exercises startup success, successive/all failures, protocol/outbound/timeout/invalid-health responses, late probes, GET recovery, non-replayed POST/PATCH/PUT/DELETE, simultaneous failure, priority resumption, cooldown and later manual recovery, destination HTTP/TLS/timeouts, hung fetch/body adapters, queue deadlines, cancellation, stale responses, rapid offline/online transitions, hidden documents, disposal, bounded diagnostic records, cookies and Retry-After at header time.

`tests/proxy-recovery.test.mjs` exercises startup recovery through the existing diagnostic command; redirects and cookies; independent tabs and history; dynamic fetch during failover; no automatic page reloads; stale/closed navigation disposal; actual CSS/JS/module/image resource conversion; and new website WebSockets waiting for recovery or cancelling with their navigation. Actual network WebSockets remain unverified.

`tests/libcurl-lifecycle.test.mjs` executes the actual installed CurlSession/HTTPSession JavaScript classes with native calls and timers stubbed. It reproduces both pinned-library defects, verifies cleanup ordering/no duplicate frees, checks delayed-body cancellation and retirement, and verifies the guarded healthy request path. This does not instantiate WASM or perform live HTTP.

Existing request tests continue verifying navigation-scoped deduplication, CORS-related Origin/Referer headers, redirect method/header rules, rate limiting, URL rejection, and exact curl failure code details. Full-suite results are recorded, not inferred from build success.

## F. Unverified scenarios

No live browser, file:// opening, browser console observation, actual public Wisp handshake, live HTTPS fetch, login, search-engine results, streaming media, downloads, or real website WebSocket was tested in this stage. Chromium, Opera GX, Safari, Windows and mobile behavior remain unverified. Browser-access restrictions were not bypassed using a local server or another browser.

## G. Remaining risks and rollback

Public relays and the example.com health target are external dependencies. A single healthy control destination is useful evidence, not proof that every destination is reachable. A blocked health destination can prevent startup validation. The pinned libcurl build's Wisp cache and session allocation/polling methods are used by narrow compatibility guards; their native and browser event ordering still need real-browser testing. Late destination-only stream errors after headers may not be fully exposed by that pinned library; this stage does not promise transparent streaming recovery. Controller settlement is tested; real-browser long-run memory profiling is not.

The current root release is unchanged, so using it requires no rollback. Its SHA-256 is `749849fd30271ecd879cf4a51c10e506f9eca783404008eedf77161faccced35`.

A complete pre-change project snapshot is in `backups/stage1-baseline/project.tar.gz`; checksums are in `backups/stage1-baseline/SHA256.txt`. It contains the application and relevant source/tests/docs, not private key material.

To restore source safely, first save any newer work. Extract the archive **into a separate directory**, then copy back only the files changed by this stage: `standalone/transport.js`, `standalone/network-policy.js`, `standalone/proxy.js`, `public/app.js`, `public/settings-view.js`, `scripts/standalone.mjs`, and `tests/network-policy.test.mjs`. Remove only the stage's new `standalone/connection.js`, reliability fixture/tests and report if abandoning the implementation. The archive's `VOID-III.html` restores the exact original release if needed. Do not extract over unrelated later changes indiscriminately. Regenerate source archives only after choosing which source to retain.

## H. Final build

Candidate: `candidates/stage1/VOID-III.html`. Preserved release: root `VOID-III.html`.

The build must pass inline JavaScript parsing, embedded WASM validation and source/asset consistency checks recorded in `test-results/stage1/verification.json`. Those checks establish packaging integrity, not functioning live browsing. **Stage 1's full zero-regression acceptance remains unverified; the candidate has not replaced the release or been pushed to GitHub.**

Technical references: [pinned libcurl.js source/API](https://github.com/ading2210/libcurl.js) and [official curl error-code definitions](https://curl.se/libcurl/c/libcurl-errors.html). In particular, destination DNS/connect/TLS/timeout errors are not by themselves proof that a Wisp relay is down.
