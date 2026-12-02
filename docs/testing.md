# Executed verification and compatibility

Verified locally in Chromium on **October 12, 2026** (America/Los_Angeles). Tests use the actual application, service worker, Scramjet rewriter, Epoxy transport, and Wisp relay. No mocked proxy responses or direct destination iframes substitute for the proxy pipeline.

## Automated checks

`npm test`: **10 tests passed**.

- Address normalization: HTTP/HTTPS, domains and ports, IDN, queries, query encoding, internal addresses.
- Invalid / unsafe schemes, malformed URLs, embedded credentials, and unknown internal routes.
- Public-IP classification and denial of private, loopback, reserved, link-local, multicast, and IPv4-mapped private IPs.
- Exact local Host and WebSocket-origin checks, including denial of missing origin and alternate relay paths.
- Legacy unified-settings migration, HSV color round trips and input validation, platform-specific keybinding normalization and conflicts, all four search URL templates, and safe panic destinations.

`npm run test:browser`: **15 integration checks passed** in the completed run.

- Startup, default purple theme, local JetBrains Mono font loading.
- HTML, external CSS, CSS-referenced font, image, JavaScript, ES module dependency graph, fetch, and XMLHttpRequest.
- Multiple independent live tabs; DOM input and JavaScript counter state survive tab switching and appearance changes.
- Client pushState / replaceState, Back / Forward, and history.state preservation within the live document.
- Server and document cookies, HttpOnly visibility, persistent localStorage, and reload.
- Relative navigation, redirects, final address synchronization, and cookies set on a redirect response.
- Actual GET and POST form requests and their submitted values.
- New-window link routing to an application tab and removal of its frame on close.
- Stop loading updates the real navigation context and removes the loading indicator.
- Theme / accent persistence across app reload and viewport bounds.
- Public example.com content loaded through the network transport.
- Default Bing search produced **one actual result entry in the latest run**, with destination links.
- Website data clearing removed site storage and old cookies and closed page frames.
- Saved tab addresses restored; web tabs loaded on first selection.
- **No uncaught JavaScript or error-console messages in the final suite, including tab cleanup.** Chromium's warning about same-origin nested sandbox frames is expected; the shell remains on a separate origin.

`node tests/layout.mjs`: desktop Appearance / Credits and a **390 × 844** mobile layout passed viewport checks and were visually inspected. Desktop captures use **1440 × 960**. A mobile grid-placement defect discovered during screenshot inspection was corrected; the targeted test verifies that the workspace fills the mobile viewport.

`npm run test:ui`: **17 interaction checks passed** for the updated version 1.2 interface.

- Old appearance/font/restoration preferences and saved Appearance/Credits tab addresses migrate into unified Settings without losing saved choices.
- All seven sections have stable panel dimensions, selected navigation states, and independent content scrolling.
- Theme switching and geometrically centered accent checkmarks; circular custom-color button and saved custom swatch.
- Custom picker hex validation, live preview without premature persistence, Cancel restoration, Apply persistence, pointer dragging, touch, keyboard saturation/brightness, hue adjustment, and outside dismissal.
- Ten font choices, actual local Inter loading, density/motion preferences, and refresh persistence.
- Custom dropdown arrow/Home/Enter/Escape navigation and outside dismissal; blank/Home new-tab preference.
- Shared engine selectors, Google confirmation/cancellation, synchronization, and persistence.
- Shortcut recording, conflict rejection, immediate execution, individual/all resets, clearing the optional panic binding, and persistence.
- Live proxy page state survives settings/theme changes; trusted shortcuts also execute while the remote page has focus.
- Multiple-tab closing confirmation/cancellation and reopening by address.
- Real engine version and successful connection test through Epoxy transport.
- Confirmed preference reset and history deletion with separate scopes; reset keeps the existing browsing contexts.
- A saved startup URL loads through the actual proxy on refresh. Disabled address search rejects queries while accepting direct URLs; searches configured for a new tab create one and route to the chosen endpoint.
- Responsive settings at 390 × 844, SVG branding, and absence of native select/color-picker controls.
- Panic rejects unsafe URLs and immediately navigates the host page to the saved destination without a native dialog.
- No uncaught application or integration error-console messages in the completed suite.

The updated Home was also visually inspected in the Codex in-app browser, where existing saved tabs migrated. Platform-label tests distinguish Option, Command, and Control.

`node tests/edges.mjs`: **4 targeted runtime checks passed**: invalid-address validation, Back to the new-tab page and Forward to the retained live page, actual denial of a localhost destination with functional Retry, and HTTP rejection of a nonlocal Host header. Expected upstream failure responses are handled by the application error page, without an uncaught JavaScript exception.

Additional public-site browser checks loaded Wikipedia's proxy article and MDN's JavaScript page through the proxy. MDN's real **Switch color theme → Dark** control was exercised and the document's `data-theme` changed to `dark`, verifying its JavaScript interaction.

The visible Codex in-app browser also rendered example.com through the proxy after upgrading a previously installed worker. First-install startup was then verified on a fresh origin (temporary ports 3300 / 3301). The runtime waits for the active worker and reloads its own bootstrap document once when necessary; browsing frames start only from that controlled document. The temporary test servers and browser tabs were closed after verification.

The machine-readable final integration results and fixture request log are in `test-results/browser-results.json`; settings results are in `test-results/ui-results.json`; the new browser-overhaul results are in `test-results/overhaul-results.json`. Screenshots are in `test-results/`. These generated files are not included in the source archive.

## Version 1.2 browser overhaul

`npm run test:overhaul`: **15 integration checks passed**.

- Original purple/black SVG identity, Home as the default new tab, and exactly one trailing New Tab control.
- Character-by-character URL entry preserves both slashes, paths, query parameters, fragments, and cursor selection during background proxy history updates. Normalization happens at submission.
- Home hides and restores the existing website frame and JavaScript counter through Forward.
- Seven horizontal Settings sections retain fixed dimensions and remember the selected section when returning.
- All nine sliders apply immediately, display default markers/values, and reset independently. Reset Appearance restores its defaults. Large font/control/spacing values remain within the viewport.
- Quick Settings and full Settings share theme, numeric density, bookmarks visibility, search, and tab orientation preferences.
- Bookmark add/open/copy/remove, drag ordering, keyboard ordering, menu ordering, horizontal/vertical bars, and refresh persistence.
- Tab orientation switches preserve live page state; layout and restored tab addresses persist after refresh.
- Context-menu actions, keyboard dismissal, close/reopen, and native text-field context menus.
- Four synchronized search engines; canceled Google confirmation preserves the prior engine.
- Alt/Option defaults, shortcut execution, recording conflict rejection, reset, and ordinary address editing.
- Metrics show the actual runtime endpoint and document, real nonzero active handlers during a slow request, unavailable browser-cache data, and refreshed storage/page measurements, and real offline status changes.
- Utility-panel hover expansion, pointer interaction, delayed collapse, keyboard opening, and Escape dismissal.
- OS and application reduced motion, responsive controls at 390 × 844, and desktop/mobile viewport bounds, including vertical bookmarks on narrow screens.
- No uncaught application or error-console messages.

The previous UI suite was adapted to the new navigation and control labels, then rerun rather than discarding its migration, custom picker, Google warning, panic, privacy, and proxy-state checks. Unit checks additionally cover migration of old default shortcuts while retaining custom bindings and avoiding new-default conflicts.

## Issues found and corrected

- Added actual service-worker fetch routing rather than assuming the imported controller registered it automatically.
- Fixed both cached-worker upgrades and embedded-browser first-install routing timing.
- Corrected document-level listener registration for the upstream event plugin.
- Synchronized document.cookie writes with the controller jar before immediate fetch requests.
- Settled late requests from closed frame contexts without upstream "No frame found" errors.
- Corrected mobile grid placement and added an explicit workspace-width assertion.
- Chose a search endpoint that returned real results on the tested network.
- Separated address editing from destination synchronization; background navigation no longer overwrites in-progress text or cursor position.
- Kept existing tab controls in place during background state changes to preserve focus.
- Preserved keyboard focus when the utility handle expands, and stopped its uptime timer when closed.

## Genuine limits

- Metrics count active proxy **handlers until response handoff**, not every streaming network download. Queued commands are shell commands waiting for the runtime, not a fabricated network queue. Request counts may remain positive until an upstream operation finishes after Stop/Close.
- Document load/paint/resource timing is read from the active proxied frame when accessible and includes proxy overhead. Host JavaScript heap is labeled separately. Browser page-cache internals are unavailable; Cache API entries and storage estimates come from their respective origins. Local-storage size measures serialized UTF-16 text, not physical disk allocation.
- The custom context menu applies to VOID III chrome, bookmarks, and accessible shell links. Remote documents and editable fields keep native menus so copying, editing, and site-specific actions remain available.
- The Widgets area contains a working uptime display and an explicitly labeled empty area for future widgets. It has no nonfunctional action buttons.

- In the earlier compatibility run, five engine URLs were exercised through the proxy with the query "browser proxy" (`node tests/search-compatibility.mjs`). Bing loaded its search page and the latest regression suite independently verified a clickable result. DuckDuckGo and Google displayed human verification challenges; Brave displayed its CAPTCHA page; Startpage redirected to an access-denied page. These are upstream restrictions, not successful search results. Startpage has since been removed from both selectors. Google selection requires the custom compatibility warning, and Browsing states that search sites may block requests. Bing is the verified default. Results and restrictions can change with the network or site.
- The proxy core is a **pinned prerelease**, not a complete browser engine. Site compatibility depends on its rewriter, the host browser, and the remote site. It does not guarantee arbitrary modern sites, CAPTCHA flows, account authentication, or all browser APIs.
- Basic cookies, HttpOnly visibility, and localStorage were tested. Exhaustive SameSite / cross-site cookie semantics, OAuth, WebAuthn, payment flows, or login to real accounts were not tested.
- Live tab switching preserves page state. Refreshing the application rebuilds browsing contexts; optional restoration preserves tab addresses, not arbitrary JavaScript heap state or an entire prior session history.
- HTML and URL-encoded GET/POST forms were tested. File uploads, streamed multipart forms, large downloads, and POST-history resubmission behavior were not verified.
- Images and fonts were tested. Media playback, DRM, WebRTC, EventSource, arbitrary WebSockets, remote workers, and a site's own service worker were not verified. Private networks, local devices, direct IP destinations, UDP, and non-web ports are intentionally unavailable.
- Removing a tab destroys its browsing context and associated page observers/timers/registration. The upstream transport may finish an already dispatched network operation; complete cancellation of every tunneled request is not guaranteed by the controller's RPC API. Late requests cannot recreate a closed application tab.
- Host-browser shortcuts can override application shortcuts. The shell and trusted key events from top-level proxied pages support customized bindings when the host delivers them; nested frames and host-reserved keys cannot be guaranteed. Panic uses a direct host-page navigation, bypasses VOID III's own close prompt, and cannot guarantee bypassing a remote site's own before-unload behavior.
- Loopback HTTP supports service workers on localhost. This application requires a running server and cannot run by opening index.html directly. This workspace is a locally running application; a public production deployment was not performed.
