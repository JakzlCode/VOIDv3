# Stage 5 — UI, navigation and tab controls

Date: November 5, 2026. Application version remains 1.3.4.
Candidate: `candidates/stage5/VOID-III.html`.
Status: ready for manual browser acceptance; no promotion or GitHub push.

## A. Baseline and preservation

The Stage 4 artifact verifier passed against the modular source before editing. Baseline `npm test`: **450 passed, 0 failed, 0 skipped**. The user's ten successful Opera checks are accepted as user-reported Stage 4 evidence, not tests performed by this agent. The source and existing candidates were backed up to `backups/stage5-baseline/project.tar.gz`; checksums are in `backups/stage5-baseline/SHA256.txt`.

Protected SHA-256 values:

- Original release: `749849fd30271ecd879cf4a51c10e506f9eca783404008eedf77161faccced35`
- Stage 1: `cb94ee7c796f3de56bad4efe1a6d35248b328e16b82f3b10ca91da2dfa6cce81`
- Stage 2: `a218162e2c3faa1736bc485c4f90310dc4eacf361940c935de181dd45167d968`
- Stage 3: `75f05df75564df845d2b162d46d22e5ebedbeef158bebb88b5670e964a916195`
- Stage 4: `297cfbea01d2c61b169db36fc4f63f77e80d2d3def9509ac3bc263416fea6a8a`
- Baseline archive: `96883e9d25730e5c96a005a6de7d087ea57f10dd57c95eb78a62b0d53f0dc7c0`

The Stage 5 artifact verifier checks these protected files and records the new candidate hash, byte size, changed-source inventory and embedded-source consistency in `test-results/stage5/verification.json` and `source-changes.json`. Connection management, scheduler/transport, WASM, cookie/session policy, CORS policy, URL checks, resource cache and scrolling implementation remain byte-identical to Stage 4. The existing renderer/runtime are extended rather than replaced. No dependency manifests or existing build scripts changed.

Modified areas: public appearance/settings/search/logo/shortcut modules; shared controls and settings CSS; relay row presentation; tab state, navigation and application wiring; new tab audio/fullscreen modules; standalone navigation, bootstrap and strictly validated audio-status messages. The artifact inventory gives exact filenames and hashes.

## B. The 14 improvements

1. **Implemented — Wisp readability:** name, endpoint, active badge, status and timings have distinct hierarchy. Verbose test data is expandable, with open details preserved during updates. Existing Test/Select, automatic/manual/fallback, custom servers and diagnostics use their existing handlers.
2. **Implemented — Automatic logo:** first in the selector; uses authentic white for Void/Midnight and black for Paper. Custom surface contrast also selects white/black. All four manual assets remain selectable, with persistence and preview synchronization. Automatic no longer chooses purple variants or the legacy remote automatic source.
3. **Implemented — scanning indicator:** `Scanning…` is followed by a small rotating ring only for the endpoint currently being tested. Completion, failure, timeout and cancellation remove it through the existing snapshot state. Reduced motion leaves a static ring. No polling was added.
4. **Implemented — Quick Settings accents:** all five original colors come from one shared preset module. Selected states, saved custom accent and full Appearance controls share existing preference state.
5. **Implemented — motion synchronization:** speed zero and Reduce Motion now represent the same state. Turning motion back on restores the last nonzero speed, or 90% if none exists. Settings, Quick Access and Quick Settings use the same update path. System reduced-motion handling remains. UI animations stop at zero; website scripts and website CSS animations are unaffected.
6. **Implemented — dividers:** a shared low-contrast divider separates major settings groups. Slider rows no longer each receive a divider. Existing redundant group bottom borders are removed.
7. **Implemented — Tab 9:** explicitly named Switch to Tab 9 and selects index 8, rather than the final tab. It remains unassigned by default, consistent with tabs 1–8 and the existing fresh-install policy. Recording, conflicts, resets, saved bindings and missing-ninth-tab handling use existing logic.
8. **Implemented — hyperlinks:** theme-aware contrast-adjusted link color, underlining, hover/focus states, and small external icons for HTTPS links opening another tab. Website iframe link styles are untouched. Attribution URLs are retained.
9. **Implemented — Startpage:** appended to the built-ins with the exact requested HTTPS template, safe query encoding and a bundled independent search icon in Startpage-like colors (not an official-logo claim). Existing selections, custom engines, management and Google's warning remain.
10. **Implemented structurally; visual acceptance pending — icon centering:** icon-only buttons use grid centering, zero text padding and block SVGs. Shortcut reset/clear hit areas are square. Existing SVG viewBoxes, accessible names and controls remain. Scaling and optical alignment have not been inspected in a browser.
11. **Implemented — settings spacing:** major groups use a shared modest section gap and heading spacing; individual controls retain compact spacing. Relay details and actions remain responsive.
12. **Implemented — navigation corrections:** details and limitations below. Added regression tests cover the reported sequence and related edge cases.
13. **Partially implemented — per-tab audio:** exact 0–200% state and slider, independent mute, activity indication, session/reopen preservation and supported HTML-media gain processing. Arbitrary Web Audio applications, existing third-party audio graphs, DRM and browser autoplay constraints cannot be universally controlled. Actual playback/gain remains browser-unverified.
14. **Implemented API/lifecycle; browser acceptance pending — Fullscreen Tab:** native fullscreen of the website viewport, explicit exit control, native Esc handling, owner tracking, denied-request messages and delayed-permission cleanup. Browser authorization and actual fullscreen display remain unverified here.

## C. Navigation fix

The original reported Opera skipping sequence was not reproduced in a real browser because file access remains restricted. The audit found concrete paths that could discard or misrepresent navigable history:

- Going from the internal Home view to another website closed the proxy tab and cleared its entire history. The Home view now preserves the live tab/history and subsequent navigation appends normally.
- At the first committed page, Back unconditionally opened Home even when a pending or failed replacement should return to the committed page. The frontend now routes that case to the proxy.
- History entries and forward-history truncation occurred before HTML rewriting had succeeded. A failed render could commit an unusable entry. History now commits only after successful rendering, guarded by the current navigation controller.
- Reload discarded the current entry's state; rapid traversal used the old committed index while a traversal was pending. Reload preserves state, and repeated traversal uses the pending target cursor. Failure/stop clears that cursor. A pending non-traversal can be cancelled back to its last committed page.
- The virtual runtime exposed native iframe `history.length`, not virtual tab length. It now exposes the virtual length/index and updates them on push, replace and traversal. Hash changes stay in the same document; no resource fetch is needed. Traversal dispatches the applicable hashchange as well as popstate.

Ordinary HTTP redirects remain one navigation. JavaScript assign pushes, replace replaces. Same-host entries are never collapsed by hostname. Each internal tab keeps independent history. Existing scroll restoration behavior is retained; no new scroll-position restoration system was introduced.

`stage5-history.test.mjs` has ten focused cases: same-domain and cross-domain A/B/C/Back/Forward, HTTP and JavaScript redirects, push/replace state and reload, forward truncation, failed rendering, rapid Back, cancellation, independent tabs, hashes, Home preservation and Back during a pending first-page replacement. These execute the real proxy with controlled networking and a runtime VM; they do not prove the original live site is fixed in Opera.

## D. Audio architecture and limits

`public/tab-audio.js` provides shared normalized tab state and a small self-contained media controller serialized into each page runtime. `TabManager` owns volume, mute and last-nonzero values; switching, reload and reopening preserve them. Volume is an integer clamped to 0–200. Muting leaves volume unchanged. Zero retains last-nonzero preference.

HTML audio/video elements use their native volume/mute descriptors under a tab multiplier, while website-facing getters retain the site's own requested values. Elements in the document, newly inserted elements and detached `new Audio()` played later are tracked. The observer processes added subtrees rather than repeatedly scanning the entire document. Same-origin child runtimes receive their parent internal tab's audio settings. Foreign frames remain blocked by Stage 4 policy.

Boosting creates at most one AudioContext per runtime and one source/gain pair per supported media element. It is requested only above 100%; supported media reuses its graph. A suspended context preserves basic volume/mute and reports a limit until a user interaction inside the website permits activation. Failed source attachment falls back to native scaling (at most 100%) and reports the limitation. Source/gain nodes, observers and listeners are released on document retirement; the AudioContext closes. Reinserted elements reuse their source rather than creating an invalid second source.

The small speaker/mute button appears for playing or modified tabs. The tab context menu exposes Mute/Unmute and a compact volume popover with exact 1% steps. Popovers support keyboard controls, Escape and outside dismissal. The activity flag means detected media playback; it is not an audio waveform measurement and can be untrusted page-reported metadata.

Limits: arbitrary AudioContext-only music/games are not controlled; a media element already connected to another graph may reject source attachment; browser autoplay, media CORS, encrypted playback and platform volume rules may restrict gain or even basic programmatic volume. Native track UI changes and websites modifying media prototypes can interact with the wrapper. No universal sound control or distortion-free boost is claimed. Gain above unity can clip loud source audio; no compressor/limiter or external library was added. Browser tests are required before relying on this feature.

## E. Fullscreen architecture

`TabFullscreen` fullscreens `#viewport`, preserving the actual proxy iframe. The toolbar, internal tabs, bookmarks and footer lie outside that element, so native fullscreen hides them. A small Exit Fullscreen button inside the viewport remains keyboard accessible; Esc uses the browser's native behavior.

Ownership follows the active internal tab. Switching, closing, navigating to Home or receiving a delayed grant for an obsolete owner exits fullscreen. Navigation to another web page in the same tab retains fullscreen ownership. No iframe is cloned or reloaded for entering/exiting. Native fullscreenchange restores control state. A rejected or unavailable API produces a clear toast. Appropriate fullscreen permission attributes are present on the existing host/page frames; sandbox origin isolation remains.

This feature requires a direct user click and browser support. It cannot bypass permissions or guarantee fullscreen on all mobile/Safari configurations. Website-initiated video fullscreen remains distinct. Simulated tests cover successful/denied entry, native exit, UI exit, owner changes, navigation and delayed permission; actual video/audio/scroll behavior still needs manual testing.

## F. UI and accessibility

The existing theme/font/accent/token system is retained. Relay rows group low-priority details in native keyboard-accessible details elements. Status text and active badges avoid color-only communication. Scanning is driven by existing management state. Links use a computed contrast-safe color against the actual theme background, including extreme custom accents; external-link masks are embedded SVG data.

Shared button centering corrects the inherited padding problem on small reset controls without arbitrary SVG offsets. New controls have accessible names and focus behavior; range inputs use native keyboard/pointer behavior. Reduced motion applies to host UI only. Major group borders/spacing use shared tokens, and narrow layouts continue to wrap actions or scroll existing navigation rather than introduce a second sidebar.

## G. Automated testing

- Baseline: **450 passed / 0 failed / 0 skipped**.
- Final full suite: **491 passed / 0 failed / 0 skipped**.
- **41 new tests** across `stage5-ui.test.mjs`, `stage5-history.test.mjs`, and `stage5-audio-fullscreen.test.mjs`.
- Existing Stage 1–4 networking, security, resources, storage, scrolling and stress assertions remain.
- Five older UI test files required targeted expectation updates because they explicitly required Startpage to be absent/four engines, Automatic last/purple, or independent Reduce Motion/speed values. Their validation, conflict, custom icon, persistence and last-enabled-engine assertions remain; none was removed or skipped. Custom icon tests now locate custom engines by stable ID rather than a hard-coded fifth position.
- The nine existing finite Stage 4 stress scenarios execute in the full suite: navigation/tab churn, rapid replacement, cancellation storms, resources, offline/recovery, non-replay, WebSockets, dynamic Fetch/XHR and settings changes. A copy of this run's results is in `test-results/stage5/stress.json`.
- New finite stress: 100 media-controller lifecycles and 100 fullscreen enter/exit lifecycles with controlled browser API adapters. Each media lifecycle closes its graph and observer. These are not hardware playback or elapsed browser soak tests.
- Artifact verifier checks protected hashes, inline module parsing, exact valid pinned WASM, embedded updated source/assets, unchanged networking/security/scrolling modules, no external application code/styles/fonts and the expected fullscreen/audio/search UI wiring.

Logs and machine-readable build/source verification are in `test-results/stage5/`. No mocked result is presented as real browser functionality.

## H. Browser testing

No new real-browser testing was performed. The prior local-file browser restriction is still binding; no localhost, alternate browser, native UI, automation or other workaround was attempted. The user's prior Stage 4 Opera acceptance does not verify Stage 5. UI layout, native range hit testing, touch, true playback/gain, autoplay and Fullscreen API permissions remain manual checks.

Safe acceptance: open Stage 4 and Stage 5 from their separate candidate folders in separate temporary browser profiles, using `file://`. Verify:

1. Actual Wisp/HTTPS initialization, manual selection, Test All/cancellation, recovery and a JS-heavy site.
2. Relay hierarchy/spinner; all three themes; Automatic and all four manual logos; all accent presets/custom color.
3. Motion toggle ↔ speed 0 ↔ previous speed, reload persistence, system reduced motion, Quick Settings and starred controls.
4. Settings groups/dividers, links and keyboard focus, icon centering at small/default/large font sizes, both tab orientations and a narrow viewport.
5. Assign Tab 9; verify the ninth of ten tabs is selected. Select Startpage and inspect the actual search result page without treating a challenge or error as success.
6. Same-domain A/B/C/Back/Forward, redirect, Home then another page, failed/pending navigation, SPA push/replace, hashes and two independent histories.
7. Two tabs with non-sensitive playable audio/video fixtures. Check 0/1/50/75/100/150/200%, independent mute and restored volume, dynamic media, navigation/reload/reopen and closing a playing tab. Record blocked autoplay or unavailable boosting separately.
8. Fullscreen from the toolbar: Esc/UI exit, same-tab navigation, switching/closing owner, video/audio/scroll state and permission denial. Confirm the iframe is not recreated for fullscreen.
9. Existing bookmarks, custom engines, Panic Key, tab cloaking, about:blank, Quick Access and mouse/trackpad scrolling.

## I. Known limitations

Audio is a supported subset with explicit fallbacks, not browser-wide audio mixing. Fullscreen is permission-dependent. The exact live navigation report and optical layout remain unverified. Startpage may challenge/reject relay traffic; only query construction and application integration were tested. Stage 4's cross-origin iframe/resource restrictions and synthetic-origin limitations remain unchanged. No native browser security or device testing is claimed. The previous custom remote automatic logo source is superseded by the requested authentic white/black Automatic behavior; manual built-in variants remain.

## J. Release readiness

**Prepared for manual acceptance, not approved for promotion.** Build and automated tests pass; protected releases/candidates remain unchanged. All 14 areas have implementation, with audio explicitly partial and native visual/fullscreen/playback checks pending. No Git operations, GitHub push or release replacement were performed.
