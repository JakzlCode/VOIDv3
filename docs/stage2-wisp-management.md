# VOID III Stage 2 — Wisp management candidate

Date: November 2, 2026 (America/Los_Angeles). Application version remains 1.3.4.

**Release status: candidate only; not approved for promotion.** Build output is `candidates/stage2/VOID-III.html`. Neither the original release nor the Stage 1 candidate is replaced. The Stage 2 controls and networking changes have automated coverage, but real-browser verification remains restricted.

## A. Architecture

The authoritative development source contained Stage 1's connection manager and reliability fixes. The root release remained the older working HTML. There is no local Git repository, so Git status reports “not a git repository”; no repository was initialized and no destructive Git operation was used.

A pre-change Stage 2 snapshot is saved at `backups/stage2-baseline/project.tar.gz`, with checksums beside it. It contains the existing source, tests, documentation, original HTML and Stage 1 candidate, without private key material. Existing changes were retained.

The existing settings system still owns persistence under its existing settings key. `public/relay-config.js` defines normalized relay configuration shared by persistence and transport: automatic/manual mode, preferred endpoint, automatic fallback, disabled built-ins, and up to ten custom endpoints with optional names. Invalid stored entries are discarded; a usable enabled configuration is restored if necessary. Existing appearance, bookmarks, shortcuts, tabs and site storage are unchanged.

`public/relay-settings.js` is a section of the existing Advanced settings page. It uses the existing Dropdown, modal, button, spacing and scrolling systems. Search and starred-setting metadata point to the actual relay controls; complex relay settings use direct navigation from Quick Access rather than duplicating connection state.

The UI calls `StandaloneProxy.manageRelays()` and reads `relaySnapshot()`. This narrow application API delegates to the existing `RelayConnection` in `standalone/connection.js`. No relay commands were added to the untrusted website-frame message bridge. The hosted development adapter is unchanged and shows that these controls are standalone-only.

Connection state, active endpoint, request counts, cooldowns and history come from the existing manager. Updates are driven by its existing request/state notifications and explicit management actions, with no periodic relay health polling.

## B. Implemented features

- Advanced → Proxy / Wisp Servers: exact active endpoint, actual connection state, automatic/manual mode, last successful connection, failure category/time, separate WebSocket handshake and HTTPS validation durations, recovery count and active/queued requests.
- Automatic selection retains Stage 1 cooldown/failover behavior and keeps a healthy active relay. It does not switch merely because another server measured faster.
- Manual selection validates a requested server before activation. Automatic fallback is the default; stay-on-selected-server mode only retries the preferred endpoint and reports unavailable when it fails. The UI identifies fallback when active and preferred endpoints differ.
- Per-server list: built-in/custom label, exact endpoint, optional name, last known status, actual timing measurements, last user-test result, failure reason, Test and Select controls.
- Custom `wss://` endpoints: add optional name, normalized duplicate detection, removal confirmation and persistence. HTTP, insecure WS, malformed URLs, embedded credentials and fragments are rejected. Meaningful endpoint paths and queries are retained. Built-ins can be disabled, not permanently deleted. At least one server must remain enabled.
- Restore defaults returns to the five original built-ins and automatic selection. An active server cannot be removed or disabled: switch away first. This also applies when restoring defaults while a custom server is active; the UI explains the restriction.
- Test and Test All reuse Stage 1's WebSocket/protocol/outbound HTTPS validation. Test All is sequential, shares the existing 45-second overall cycle deadline, and can be cancelled. An active-server test reuses its session; no new handshake duration is invented for that test. Unattempted endpoints remain untested.
- A failed explicit switch keeps the current healthy HTTP session and prior preference. No success is reported before the requested endpoint passes validation. Failed attempts respect cooldown before another switch/test.
- Expandable diagnostics: state, active relay, mode, generation, counters and the bounded 30-event history. Copy Diagnostics exports allowlisted fields only; custom paths, query strings and labels, request samples, cookies and browsing data are omitted. Relay hostnames remain, with a visible privacy notice. If clipboard access is denied, a selectable text field provides a manual-copy fallback.
- Public relay privacy/metadata explanation appears in the existing settings design. No third-party relay is described as inherently trusted or anonymous.

## C. Safety measures

libcurl's endpoint setting is global. Testing another relay while an HTTP request or website WebSocket is active could send new native connections through the wrong relay. Management operations therefore require idle page requests and no website WebSocket sessions still using the native library. They fail with a clear busy message instead of interrupting active work.

Once accepted, a test or switch reserves the **existing recovery promise/operation lock**. The existing scheduler stops dispatching new work until the operation settles. No second connection manager or scheduler was introduced. Existing queue deadlines and navigation cancellation still apply while waiting.

An alternate test creates a temporary HTTP session, uses the existing validation routine, closes that session and its Wisp link, then restores the global endpoint before releasing the lock. The active HTTP session, generation, cookie jar, renderer and tab documents remain unchanged. A manual switch follows the same validation path, then retires the old generation and activates the validated session. If validation fails and the previous connection is still healthy, it is retained and queued work resumes on it.

The existing generation guards, delayed-body cancellation guard, native polling cleanup, stale Wisp-close protection, response contract, rate-limit handling and safe GET/HEAD replay policy remain. POST/PATCH/PUT/DELETE requests are not automatically replayed. Tests cover queued POST submission once after a failed switch and rejection of a switch while a POST is active.

Native WebSocket sessions are tracked separately from rendered page contexts. The pinned library may leave a connection in flight when its page closes; management remains blocked until native cleanup completes. If that session never finishes, reloading the application is the supported fallback. This avoids changing the global relay under abandoned native work without rewriting website WebSocket behavior.

The final diff review and artifact checks preserve these files exactly against the Stage 2 baseline: request scheduler/transport, network policy, renderer, session store, page runtime/JavaScript rewriter, scrolling/elasticity, appearance, bookmarks, tab identity, search, HTML shell, build pipeline, package manifests, and original Stage 1 relay/lifecycle tests. Existing settings CSS is retained, with scoped relay styles appended.

## D. Automated test results

Baseline: **278 passed, 0 failed, 0 skipped** (`test-results/stage2/baseline-unit.log`).

After implementation: **324 passed, 0 failed, 0 skipped** (`test-results/stage2/full-unit.log`). No existing test was removed. Forty-six focused cases were added, including additions to the existing proxy integration suite.

Coverage includes configuration persistence and migration, duplicate/credential/scheme rejection, safe corrupt-data recovery, disabled built-ins, default restoration, manual fallback and strict selection, successful/failed switching, old-session retention, cooldown, busy HTTP/WebSocket guards, sequential tests, bounded/cancelled tests, late callbacks, offline/online recovery, queue resumption, unsafe-request non-replay, cookie/tab/context preservation, untrusted-frame command rejection, bounded real diagnostics and redacted copy output.

These are controlled Node tests. The transport fixture uses fake network responses; proxy integration uses controlled frame objects and a stubbed HTML renderer for navigation. Existing resource tests execute the actual rewriting code, and existing lifecycle tests execute the pinned library's JavaScript classes with native calls stubbed. They are **not** evidence of actual Wisp or website rendering in a browser.

Build and packaging validation is recorded separately in `test-results/stage2/verification.json`. It checks inline module parsing, exact pinned WASM bytes/validation, embedded source consistency, bundled asset presence, unchanged original/Stage 1 hashes, unchanged HTML shell and critical source, and no new external frontend references. Packaging checks do not establish live browsing compatibility.

## E. Browser test results

**No Stage 2 browser test was run.** In the preceding Stage 1 validation, Opera GX opened the original and Stage 1 candidate through `file://` and loaded example.com. The isolated browser then rejected local-file access and explicitly prohibited alternate-route workarounds. That restriction was not bypassed for Stage 2 through localhost, another browser surface, Playwright or direct browser protocols.

The earlier Stage 1 observations are recorded in `docs/stage1-browser-validation.md`; they do not validate Stage 2. Stage 2 UI interaction, layout, clipboard behavior, persisted reload behavior, live relay testing/switching/recovery, actual HTTPS content, cookies, tabs, dynamic resources and physical scrolling all remain unverified in a browser.

Manual acceptance, when permitted:

1. Use a fresh private window or disposable browser profile; keep both candidate files in their separate directories. Open Stage 1 and Stage 2 through their respective `file://` paths. Never overwrite the working root release.
2. Open Settings → Advanced → Proxy / Wisp Servers. Verify the active endpoint/state against Browser Metrics. Load an actual HTTPS page in each candidate and compare visible content, links, CSS/images, JavaScript and Back/Forward.
3. At idle, test one inactive built-in and then Test All. Require actual successful HTTPS validation, distinct timing fields, cancellation, and no active-endpoint/tab changes. A failed public endpoint is a recorded failure, not proof of a UI regression.
4. Select a validated server; require confirmed activation before the endpoint/preference changes. Try an unreachable custom test endpoint such as `wss://void-stage2-test.invalid/`; require failure and preservation of the previous healthy session. Remove that custom entry afterward. Use a relay you control for a custom success test.
5. Test automatic fallback and stay-selected behavior with a controlled relay outage. Confirm HTTP access-denied/rate-limit responses do not rotate relays. Check that an in-flight POST is never replayed and that page/tab state survives supported recovery.
6. Add a custom endpoint/name, change mode/fallback, then reload the same file. Verify configuration, normal appearance and bookmarks persist. Verify duplicate/invalid URLs and last-enabled-server removal are rejected; enable a built-in and switch to it before restoring defaults.
7. Expand and copy diagnostics; inspect that no page URLs, cookies, custom endpoint path/query or custom label appears in the copied data. Test clipboard fallback if the browser denies clipboard permission.
8. Compare themes, settings search/Quick Access, internal tabs, dynamic requests, cookies and mouse/trackpad scrolling against Stage 1. Record exact failures and console errors. Do not promote until the relevant regression matrix passes.

## F. Known limitations

- Public endpoints may be down, restricted or rate-limited; availability/trustworthiness was not tested in this stage. The five existing addresses were retained and no runtime infrastructure was added.
- An example.com HTTPS check proves that specific outbound path at that moment, not every site or future availability. Separate raw WebSocket-open duration is labelled as such; HTTPS validation includes actual Wisp negotiation/outbound traffic. There is no fabricated protocol-only latency.
- Alternate checks/switches briefly pause new requests and cannot start during active requests or open/pending native website WebSockets. Browsing sessions are preserved where the library permits; website sockets are never silently recreated.
- Test All has bounded duration and may leave later entries untested when earlier endpoints stall. Cancel/timeout cleans up without promoting a test session. No endless automatic test loop is installed.
- Settings persistence depends on browser storage support under `file://`; existing storage fallback is retained. Custom endpoint strings are saved locally as configuration; copied diagnostics strip their paths/queries/names.
- The existing touchpad elastic-scrolling warning and browser compatibility limits remain. This stage does not change scrolling physics, site rewriting, DRM/authentication behavior or website API support.

## G. Release status and recovery

The Stage 2 candidate is implemented and automated-tested, with a separate standalone build. **It remains unverified for live browser promotion.** The original release and Stage 1 candidate are unchanged; neither was pushed to GitHub.

Preserved SHA-256 values:

- Root `VOID-III.html`: `749849fd30271ecd879cf4a51c10e506f9eca783404008eedf77161faccced35`
- Stage 1 candidate: `cb94ee7c796f3de56bad4efe1a6d35248b328e16b82f3b10ca91da2dfa6cce81`
- Stage 2 baseline archive: `566fd74e19c67d3d9231cb258d64d5eff11443075e86f1dfcae4f7a9ee92a709`

For source rollback, first save newer work and extract the baseline into a separate directory. Restore only Stage 2's modified source files listed in `test-results/stage2/source-changes.json`; remove the added relay modules/tests if abandoning the feature. Do not extract over unrelated work or rebuild the root release. To rebuild this candidate, use `npm run build:standalone -- --output candidates/stage2/VOID-III.html`, followed by `node tests/stage2-artifact.mjs`.
