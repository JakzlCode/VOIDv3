// Newest first. Dates record the corresponding milestone or verification.
// Verified versions remain attached to their records. The display sequence
// advances at these documented milestones. Ordinary iterations increment the
// patch component regardless of how many follow a milestone.
const seriesStarts=[
 1, // Earliest hosted build
 2, // Self-contained standalone architecture
 7, // Settings and Quick Access overhaul
 18, // Stage 6 website compatibility
 27, // Tabs, navigation and appearance overhaul
];
export function changelogVersionLabel(entry){
 const version=changelogHistory.at(-entry)?.version;
 if(version==="1.5.0")return "v"+version;
 if(version && /-(?:stage|rc\.)/.test(version))return `v${version}`;
 const minor=seriesStarts.findLastIndex(start=>entry>=start);
 return `v1.${minor}.${entry-seriesStarts[minor]}`;
}
export const upcomingRelease={
 version:'1.5',
 changes:[
  "Wisp Only remains the default for HTTP and WebSockets. Experimental Bare v3 handles HTTP requests through a compatible server you authorize. Hybrid can share eligible requests with Bare once configured. No public Bare servers are bundled. Bare operators can read HTTPS content and credentials.",
  "Manage both relay types in Advanced. Import CSV, JSON, Markdown or text lists, review duplicates and provider claims, export your list and test enabled servers. New imports start disabled. Automatic selection tracks latency, health and cooldowns. Manual selection respects your preferred route.",
  "Adaptive scheduling shares capacity across tabs and document queues while prioritizing visible work. Connection limits, retry delays and session affinity protect busy servers and keep related requests together. Failed POSTs are not automatically replayed across relays.",
  "Stable builds check for signed updates asynchronously. VOID III verifies the release channel, version, increasing build revision, immutable download address, size and SHA-256 before installation. New builds can share a public version. Rollback and conflicting revisions are rejected.",
  "Review signed changes since installation, including skipped releases and same-version fixes. Skip leaves a reminder. Track download progress, export a password-protected recovery backup and choose a download or permission-based file replacement. Migration preserves preferences and supports restoring imported fonts.",
  "The resizable Logs sidebar adds severity and stream filters, search, selectable entries, follow and retention controls. Large exports include all retained entries by default and run in batches. Developer Mode adds transport inspection, verbose events and Copy Error Summary with redacted diagnostics.",
  "Logs separate HTTPS checks from icon requests, treat missing icons as informational and show queue, execution and response times. Error pages link to grouped diagnostics. Large binary downloads can continue while data arrives, subject to inactivity and total time limits.",
  "Quick Access settings work across sections. Search recognizes aliases and minor spelling mistakes. Shared dropdowns support keyboard feedback. Highlight and Scale cover the same controls. Popup blur, dismissal, address highlighting, tab icons and collapsed sidebar close controls were refined.",
  "Drop links on tabs or the address field, choose DuckDuckGo HTML and open the project from the footer. Optional December Christmas Mode adds full-window snowfall with gradual density changes. It respects Reduce Motion and can be previewed year-round in Developer Mode.",
  "Async scripts can finish independently. Inline startup, original script and stylesheet paths, relative URLs, script-loaded fonts and isolated router frames work on more sites. Worker startup supports same-origin classic dependencies and single-import Blob launchers, with clearer failures for stalled loads.",
  "Same-document navigation and history preserve more site state. EventSource, incremental text XHR, streamed POST responses, WebSocket subprotocols and frame ordering improved. Complete bodyless HEAD responses are accepted while truncated downloads still fail.",
  "Media requests retain binary range data and stream progressively. YouTube player startup can read inline page data and process incremental UMP streams. Site verification, protected content and browser codec requirements still apply. Playback is not guaranteed.",
  "Cancelled streams release queued work and ignore callbacks for retired WebAssembly handles. Hybrid Retry rechecks Wisp after transport failures. Stalled streams time out without discarding transfers still making progress.",
  "The standalone file shares font, logo and transport data with its downloadable source archive. Compressing the WebAssembly transport and reconstructing source on demand reduces file size. Combined script analysis, bounded resource reuse and deferred Logs work reduce repeated processing."
],
};
export const changelogHistory=[
 {title:'VOID III v1.5.0',kind:'Recorded release',version:'1.5.0',date:'2027-01-02',changes:upcomingRelease.changes,sources:['docs/v1.5-notes.md']},
 {
  title:'Release notes and contributors',kind:'Release candidate',version:'1.5.0-rc.5',date:'2026-12-28',
  changes:['Consolidated the v1.5 changes and clarified relay requirements, contributor roles and the roadmap.'],
  sources:['docs/v1.5-release.md'],
 },
 {
  title:'Bare v3 server review',kind:'Release candidate',version:'1.5.0-rc.4',date:'2026-12-27',
  changes:['Prepared opt-in Bare v3 presets and clarified relay privacy. No public Bare servers qualified for inclusion. Wisp Only remains the default.'],
  sources:['tests/bare-presets.test.mjs'],
 },
 {
  title:'Production updater readiness',kind:'Release candidate',version:'1.5.0-rc.3',date:'2026-12-27',
  changes:['Pinned the release verification key, separated stable update checks from development builds and prepared immutable downloads.'],
  sources:['tests/production-update.test.mjs'],
 },
 {
  title:'Updater review and build identity',kind:'Release candidate',version:'1.5.0-rc.2',date:'2026-12-26',
  changes:['Review signed changes since installation, including skipped versions. Updated the reminder and installation layout and protected same-version updates with signed build revisions.'],
  sources:['tests/updater.test.mjs','docs/v1.5-release.md'],
 },
 {
  title:'Release candidate and stability review',kind:'Release candidate',version:'1.5.0-rc.1',date:'2026-12-26',
  changes:['Preserved prerelease version labels in the changelog for the v1.5 release candidate. Production updates remain disabled.'],
  sources:['docs/v1.5-release.md','tests/changelog-window.test.mjs'],
 },
 {
  title:'Website routing, diagnostics and request scheduling',kind:'Development build',version:'1.5.0-stage8.2',date:'2026-12-25',
  changes:['Handled complete HEAD responses that advertise a GET body length without accepting truncated GETs.',
   'Routed script-loaded website fonts through the existing fetch checks and corrected Bare DELETE body framing.',
   'Preserved location fields when websites copy routes. Separated document scheduling lanes and clarified offline recovery logs.',
   'Defaulted exports to all retained events and batched large reports. Centered the loading ring inside its tab icon slot.'],
  sources:['docs/v1.5-release.md','tests/v15-stage82.test.mjs'],
 },
 {
  title:'Streaming cancellation and connection recovery',kind:'Development build',version:'1.5.0-stage8.1',date:'2026-12-24',
  changes:['Guarded late media callbacks and released cancelled transfer bookkeeping. Hybrid Retry checks a cooling Wisp connection without replaying submissions.'],sources:['docs/v1.5-release.md','tests/libcurl-lifecycle.test.mjs','tests/hybrid.test.mjs'],
 },
 {
  title:'Smaller offline package and lower runtime overhead',kind:'Development build',version:'1.5.0-stage7.1',date:'2026-12-24',
  changes:[
   'Shared embedded fonts, logos and transport bytes with the offline source download. Compressed the pinned transport binary without changing it.',
   'Deferred hidden Logs controls and search indexing, combined module analysis and rewriting, and reduced repeated stylesheet work.',
   'Applied document cache freshness limits and reduced cache budgets on memory-constrained devices.',
  ],sources:['docs/v1.5-release.md','tests/v15-stage71.test.mjs'],
 },
 {
  title:'YouTube player startup and media diagnostics',kind:'Development build',version:'1.5.0-stage6.4',date:'2026-12-24',
  changes:[
   'Kept local Request objects on their native route and isolated YouTube player state within the active website document.',
   'Added incremental delivery for UMP media responses and clearer diagnostics for unavailable playback, sign-in, network and decoder failures.',
  ],sources:['docs/v1.5-release.md','tests/v15-stage64.test.mjs'],
 },
 {
  title:'Page startup, worker launchers and error reports',kind:'Development build',version:'1.5.0-stage6.3',date:'2026-12-22',
  changes:[
   'Relative URLs using the internal document address now resolve against the active website, preventing repeated chat exceptions.',
   'Routers that probe an inaccessible blank helper frame can fall back to local history. Classic Blob workers can load a single literal HTTPS import subject to response checks. Their public HTTPS asset requests, including POST-based media segments, use the page fetch policy.',
   'Repeated website errors are grouped briefly. Developer Mode places Open Logs below the website response control and ordinary mode omits it.',
  ],sources:['docs/v1.5-release.md','tests/v15-stage63.test.mjs'],
 },
 {
  title:'Script loaders and dedicated worker startup',kind:'Development build',version:'1.5.0-stage6.2',date:'2026-12-22',
  changes:[
   'Script loaders can match the original relative paths of document scripts and stylesheets while URL properties stay absolute.',
   'Websites can detect unavailable Cache Storage and IndexedDB in isolated frames and choose their own fallback.',
   'Dynamically inserted classic inline scripts that need no rewrite run synchronously.',
   'Dedicated workers can load literal, top-level same-origin importScripts dependencies. Stalled worker and ordered script startup now signal failure.',
  ],
  sources:['docs/v1.5-release.md','tests/v15-stage62.test.mjs'],
 },
 {
  title:'Website loading, streaming and worker compatibility',kind:'Development build',version:'1.5.0-stage6.1',date:'2026-12-21',
  changes:[
   'Classic async scripts load independently so slow or failed downloads no longer hold the entire page.',
   'Streamed POST responses and text XHR progress arrive incrementally. Active media and event streams use inactivity timeouts.',
   'Added same-origin dedicated workers, including static module dependencies, inside the website sandbox.',
   'WebSockets report negotiated protocols, reject invalid offers and release stalled handshakes. Improved failure and navigation timing diagnostics.',
  ],
  sources:['docs/v1.5-release.md','tests/v15-compatibility.test.mjs'],
 },
 {
  title:'Natural snowfall and gradual intensity changes',kind:'Development build',version:'1.5.0-stage5.4',date:'2026-12-21',
  changes:['Removed cursor repulsion and the website pointer relay.','Increasing Snowfall Intensity introduces flakes above the window. Lowering it lets excess flakes exit below while existing flakes keep falling.','Choosing zero lets the field finish falling before the animation idles.'],
  sources:['docs/v1.5-release.md','tests/holiday-refinements.test.mjs','tests/holiday-refinements-browser.mjs'],
 },
 {
  title:'Christmas Mode and interactive snowfall',kind:'Development build',version:'1.5.0-stage5.3',date:'2026-12-20',
  changes:['Replaced Holiday Mode with optional Christmas Mode, available in December or year-round in Developer Mode.','Removed the old seasonal decorations and picker while keeping saved enablement and snowfall intensity.','Added a soft cursor clearing to continuously falling snow and preserved the shared motion settings.'],
  sources:['docs/v1.5-release.md','tests/holiday-refinements.test.mjs','tests/holiday-refinements-browser.mjs'],
 },
 {
  title:'Holiday previews and window-wide snowfall',kind:'Development build',version:'1.5.0-stage5.2',date:'2026-12-20',
  changes:['Added a Developer Mode holiday dropdown with an automatic date-based option.','Removed static Christmas snow and carried falling flakes across the full browser window without intercepting controls.','Kept snowfall positions stable across resize and cleaned up the canvas when changing seasons or disabling motion.'],
  sources:['docs/v1.5-release.md','tests/holiday-refinements.test.mjs','tests/holiday-refinements-browser.mjs'],
 },
 {
  title:'Holiday Mode, lightweight search and link drops',kind:'Verified build',version:'1.5.0-stage5.1',date:'2026-12-19',
  changes:['Added optional Holiday Mode with four local-date schedules and adjustable, motion-aware effects.','Added DuckDuckGo HTML alongside modern DuckDuckGo.','Added the official GitHub shortcut to the footer and support for dropping web links on tabs or the address field.','Aligned Scale feedback with the border-box center and corrected the active-tab backdrop sizing.'],
  sources:['docs/v1.5-release.md','tests/stage5-features.test.mjs'],
 },
 {
  title:'Sidebar, diagnostics popups and Settings search refinements',kind:'Verified build',version:'1.5.0-stage4.6',date:'2026-12-19',
  changes:['Centered collapsed tab icons independently of the inset close control.','Used the shared elastic scrollbar in Request Activity and related diagnostics panels.','Added a Developer Mode menu with an explicit leave action.','Ranked Settings results by titles, aliases and descriptions, with minor typo matching.','Centered all seven Logs filters and wrapped them into balanced rows when space is tight.'],
  sources:['docs/v1.5-release.md','tests/settings-search.test.mjs','tests/focus-request-monitor-browser.mjs'],
 },
 {
  title:'Address highlighting, press motion and collapsed tab controls',kind:'Verified build',version:'1.5.0-stage4.5',date:'2026-12-19',
  changes:['Highlighted void:// using the same address styling as web protocols.','Centered Scale feedback on disclosure labels and shortened Scale transitions by 12.5%.','Moved collapsed vertical tab close controls to the top-right corner while keeping tab icons centered.'],
  sources:['docs/v1.5-release.md','tests/ui-refinement.test.mjs'],
 },
 {
  title:'Shared dropdown feedback and release grouping',kind:'Verified build',version:'1.5.0-stage4.4',date:'2026-12-18',
  changes:['Fixed hover and keyboard feedback across shared dropdowns, including the Server List and Transport Mode. The Server List also shows its active filter.','Grouped v1.5 development changes under the upcoming release and preserved earlier history.'],
  sources:['docs/v1.5-release.md','tests/changelog-window.test.mjs'],
 },
 {
  title:'Subtle press feedback and independent request timings',kind:'Verified build',version:'1.5.0-stage4.3',
  changes:['Unified the press targets for Highlight and Scale and reduced Scale to 98%.','Separated scheduler wait, execution and response delivery in Logs. Completed durations stay fixed in the sidebar, copied diagnostics and exports.'],
  sources:['docs/v1.5-stage4.3-changelog.md','tests/request-log-timing.test.mjs'],
 },
 {
  title:'Logs, retention and interaction refinements',kind:'Verified build',version:'1.5.0-stage4.2',date:'2026-12-18',
  changes:[
   'Balanced and color-coded the Logs toolbar and entries, with searchable, selectable redacted diagnostics and shared dropdowns.',
   'Docked Logs and its surrounding controls with one continuous transition and added a bounded Jump to Latest.',
   'Added Maximum Retained Logs from 1,000 to 100,000 or Unlimited, with actual retention, synchronized preferences and Quick Access.',
   'Shortened popup animation durations and kept centered-dialog blur in step with the dialog.',
   'Extended Highlight and Scale feedback across tabs, Logs and menu items, and centered tab titles and icons.',
   'Removed Tab Preview and the redundant Inspect Request action. Request details remain available from their log entries.',
  ],
  sources:['docs/v1.5-stage4.2-changelog.md','tests/log-retention.test.mjs'],
 },
 {
  title:'Inline font previews and consistent popup cancellation',kind:'Verified build',version:'1.4.10',
  changes:['Browse Google Fonts now renders visible samples in their own fonts and loads only the script ranges required for the preview.','Outside clicks consistently cancel dialogs and dismiss the topmost popup, including delete confirmations and warnings.','Reduced gaps around the tab icon controls and Tab Preview.'],
  sources:['test-results/v1.4.10/'],
 },
 {
  title:'Curved overscroll on the main website viewport',kind:'Verified build',version:'1.4.9',
  changes:['Made the main proxied website scrollbar follow VOID III’s curved corner path during elastic overscroll, including on pages with square document roots. Website-defined corners and square nested panels retain their own geometry.'],
  sources:['test-results/v1.4.9/'],
 },
 {
  title:'Website scrollbars, font controls and popup stability',kind:'Verified build',version:'1.4.4',
  changes:[
   'Applied the same elastic corner geometry to eligible website scrollbars without rounding site layouts.',
   'Reused VOID III dropdowns for Google Fonts category and sorting, including keyboard control inside the dialog.',
   'Added a full-width preview size slider with a filled track and a live pixel value.',
   'Kept font results, request activity and metrics inside stable popup dimensions.',
   'Made application version markings, packaging and standalone copies derive their version from package metadata.',
  ],
  sources:['test-results/stage7-ui-refinements/report.html'],
 },
 {
  title:"Stage 7 Settings, fonts and connection reliability",kind:"Verified build",
  version:'1.4.3',
  changes:["Expanded Browse Fonts to the full supported snapshot of Google Fonts families, with search, categories, paging, sorting, and editable previews.", "Saved individually installed Google Fonts as validated local font data for offline use.", "Added browser-color-aware Tab Preview and corrected white and black logo preview surfaces.", "Kept button text stationary during press feedback and disabled scaling with Reduce Motion.", "Added rounded keyboard focus for range sliders and SVG scrollbar thumbs.", "Routed Font Manager wheel input to the local list and preserved active vertical overscroll across horizontal wheel samples.", "Restored fixed toolbar Quick Settings ordering and added direct Quick Access favorite reordering.", "Added context-menu drag-to-remove and committed menu edits only when Save was pressed.", "Kept consent acknowledgments separate from outside click, Escape and other dismissal.", "Kept Panic Key enablement independent of changes to its action, added destination normalization and green save feedback.", "Switched preferred Wisp servers directly from the manual selector.", "Added relay connection phases, bounded retry, and actionable failure messages while retaining pending navigation cancellation.", "Added three custom accent slots, least-recently-used replacement, and cross-pane selection and removal.", "Aligned current-version labels, retained historical labels and expanded project history with individually searchable features."],
  sources:["test-results/stage7-settings-ui-reliability/report.html"],
 },
 {
  title:"Standalone performance and memory",kind:"Verified candidate",
  changes:["Deferred creation of unused scrollbar and Request Activity controls.", "Reduced animation and backdrop rendering work with fewer redundant layout and style operations.", "Used native Base64 encoding for response bytes when supported.", "Avoided sending identical cookie updates after every website API response.", "Reduced standalone size to 9,716,709 bytes while preserving the runtime assets and about:blank support.", "Fixed Font Manager preview styles under the hosted browser security policy."],
  sources:["test-results/comprehensive-performance-optimization/report.html"],
 },
 {
  title:"Request scheduling and tab context menu",kind:"Verified candidates",
  changes:["Prioritized critical navigation and resources for the active tab while keeping background transfers moving.", "Added adaptive concurrency, a 24-request starting target, a 32-request default ceiling and a 64-request experimental ceiling.", "Reprioritized the queue when switching tabs and exposed scheduler statistics in Request Activity.", "Moved Duplicate Tab immediately after New Tab in the default browser tab context menu.", "Limited Confirm Before Closing to its intended website-tab conditions."],
  sources:["test-results/request-scheduler-optimization/report.html", "test-results/tab-context-menu-order"],
 },
 {
  title:"Popup blur and connection diagnostics refinements",kind:"Development candidates",
  changes:["Added adjustable background blur and a live Test Popup preview.", "Set the blur intensity range to start at 1 px, default to 4 px, and migrate old zero values upward.", "Restricted background blur to centered dialogs and synchronized opening and closing fades.", "Reduced vertical spacing in Proxy / Wisp Servers and Diagnostics."],
  sources:["test-results/centered-dialog-blur", "test-results/wisp-row-spacing"],
 },
 {
  title:'Changelog access and version history',kind:'Development candidate',
  changes:['Restored the information icon beside the About version label and kept the changelog in its own window.','Separated development entry numbers from verified application versions.',"Made changelog text selectable and retained the numbered headings and development versions.","Added wrap-safe project records, synchronized live accent and theme, and fitted the changelog scrollbar to the content."],
  sources:['tests/changelog-window.test.mjs','tests/changelog-window-browser.mjs'],
 },
 {
  title:'Full changelog window',kind:'Development candidate',
  changes:['Gave the project history a dedicated window and a fallback inside VOID III.','Restored the original empty-search position, added 6 px of bottom padding, and rounded both top corners of the General tab.'],
  sources:['tests/changelog-window.test.mjs','tests/changelog-window-browser.mjs'],
 },
 {
  title:'Menus and layout refinement',kind:'Development candidate',
  changes:['Introduced the two-column context-menu editor, reusable dividers, and drag-and-drop Quick Settings ordering.','Made outside dismissal cancel consent prompts, streamlined Search Engine settings, and tightened the bookmark and toolbar layout.',"Added customizable right-click menus for the interface, tabs, bookmarks and eligible websites.","Added drag-and-drop menu action ordering and reusable Section Dividers.","Added preview, undo, and reset controls to the context-menu editor.","Added Startpage and search-engine activation controls."],
  sources:['test-results/ui-menus-refinement/chromium/results.json','test-results/ui-menus-refinement/changed-files.txt'],
 },
 {
  title:'Tabs, navigation and appearance refinement',kind:'Development candidate',
  changes:['Added Duplicate Tab, position-aware reopening, one Settings tab, and full or simplified URL display.','Added automatic Browser Metrics refresh, optional about:blank startup, and collapsible bookmarks.','Refined tab focus, Paper previews, favicon rotation, and the scrollbar thumb’s travel during elastic overscroll.',"Added the Option/Alt + D Duplicate Tab shortcut for website tabs.","Restored closed tabs and their positions without dropping the current tab.","Added separate sidebar controls for horizontal and vertical tab layouts.","Added an expandable toolbar and a condensed URL display that follows the active address.","Added controls for bookmark-bar visibility without deleting bookmarks."],
  sources:['test-results/ui-refinement/chromium/results.json','test-results/ui-refinement/changed-files.txt'],
 },
 {
  title:'Online fonts and appearance',kind:'Development candidate',
  changes:['Added Google Fonts discovery, live preview, offline installs, and shared font availability where browser storage permits.','Retired purple logo choices, made theme previews respond to accent and layout, and refined link spacing, focus rings, curved scrollbar coverage, and Panic Key help.',"Added local WOFF, WOFF2, TrueType, and OpenType imports.","Added Font Manager preview, apply, delete, and Restore Default Font actions.","Added Google Fonts installation into local browser storage.","Kept the system SF Pro stack for VOID III branding while changing the application font.","Added layout-aware theme preview cards and live accent previews."],
  sources:['test-results/appearance-fonts/chromium/results.json'],
 },
 {
  title:'Exit confirmation and context menus',kind:'Development candidates',
  changes:['Added the Confirm Before Leaving preference, off by default.','Added context-menu behavior preferences for the interface and eligible proxied pages.',"Kept hosted browser exit confirmation separate from closing an internal webpage tab.","Added choices for VOID III and site-native right-click behavior."],
  sources:['test-results/exit-confirmation/verification.json','test-results/context-menu/verification.json'],
 },
 {
  title:'Standalone candidate package',kind:'Verified build',version:'1.4.2',
  changes:['Packaged the current standalone build as version 1.4.2 and verified its embedded application assets and source.'],
  sources:['test-results/v1.4.2/v1.4.2-integrity.json'],
 },
 {
  title:'Compact status, Settings spacing and input',kind:'Development candidates',
  changes:['Added compact Request Activity details, refined keyboard focus, and aligned the status indicator with Browser Metrics.','Standardized Settings hover shading and margins, and kept elastic scroll input working over ordinary Settings controls.',"Added a request-monitor popup to the Ready/Pending status indicator.","Reported ready, queued, active and completed request information and recent script responses.","Used keyboard-only focus treatment for ordinary tab and toolbar controls.","Kept scroll ownership from changing when the pointer moved over sliders and toggles."],
  sources:['test-results/focus-request-monitor/REPORT.md','test-results/settings-hover/REPORT.md','test-results/compact-request-status/REPORT.md','test-results/settings-control-scroll/REPORT.md'],
 },
 {
  title:'Stage 6-2 scrolling restoration',kind:'Development milestone',date:'2026-11-17',
  changes:['Restored the verified Stage 6-2 scrolling implementation and its existing settings, with comparisons against the archived reference.'],
  sources:['test-results/stage6-2-scroll-restored/REPORT.md'],
 },
 {
  title:'Scrollbar geometry experiments',kind:'Development candidates',
  changes:['Compared an anchored scrollbar, a curved overscroll thumb, and the CodePen-derived rounded-corner geometry.','Preserved the separate experimental builds so their behavior could be compared with the restored Stage 6-2 reference.'],
  sources:['test-results/anchored-scrollbar/REPORT.md','test-results/dual-elastic-scroll/REPORT.md','test-results/scrollbar-overscroll-fix/REPORT.md','test-results/scrollbar-restoration/REPORT.md','test-results/scrollbar-curved-overscroll/REPORT.md','test-results/scrollbar-smooth-bend/REPORT.md','test-results/codepen-curved-scrollbar/regression.log'],
 },
 {
  title:'Native scrolling, font management and selector resilience',kind:'Development candidates',
  changes:['Evaluated browser-owned scrolling and a hybrid native and mouse approach.','Added local font management and corrected intermittent search selector width collapse.'],
  sources:['test-results/native-scroll/REPORT.md','test-results/hybrid-scroll/REPORT.md','test-results/search-selector/REPORT.md'],
 },
 {
  title:'Loading logo and cross-instance settings',kind:'Development milestone',
  changes:['Centered the loading logo’s rotation and added a persistent automatic settings synchronization toggle. Preserved explicit appearance synchronization.'],
  sources:['test-results/stage6/ui-followup/browser.json'],
 },
 {
  title:'Stage 6 website compatibility',kind:'Development candidate',date:'2026-11-11',
  changes:['Improved JavaScript module loading, late resource updates, API responses, and application navigation.',"Improved module dependency URLs, resource lifetimes and dynamic resource insertion.","Improved client-side navigation and website-specific loading feedback."],
  sources:['test-results/stage6/REPORT.md'],
 },
 {
  title:'Smaller and faster standalone package',kind:'Development candidate',date:'2026-11-09',
  changes:['Reduced standalone size and avoided repeated work when application state, icons, or tabs had not changed.',"Made large embedded assets passive and expanded them only when used.","Kept about:blank creation and source downloads available in the smaller package."],
  sources:['docs/optimized-package.md','test-results/optimization/REPORT.md'],
 },
 {
  title:'Stage 5 interface follow-ups',kind:'Development milestones',date:'2026-11-06',
  changes:['Refined address controls, bookmark editing, request counts, compact metrics, and diagnostics logs.','Expanded settings synchronization, polished shortcut presets and favorite stars, and standardized Settings sections and sidebar behavior.',"Added Quick Settings beside the address bar.","Added configurable custom shortcuts and confirmation before applying the Option/Alt shortcut preset.","Added Request Activity and Browser Metrics disclosures for current-tab diagnostics.","Added an application log viewer with copy and clear actions.","Synchronized more settings between compatible open instances."],
  sources:['docs/stage5-followup.md','docs/stage5-refinements.md','docs/stage5-shortcut-fixes.md','docs/stage5-star-preview.md','docs/settings-sections.md','docs/sidebar-layout.md'],
 },
 {
  title:'Stage 5 navigation and tab controls',kind:'Development candidate',date:'2026-11-05',
  changes:['Refined app navigation, per-tab audio and fullscreen handling, toolbar placement, and common Settings controls.',"Added per-tab audio mute and volume controls.","Added Fullscreen Tab for an individual proxied document.","Fixed session restoration and navigation around internal Home and Settings tabs."],
  sources:['docs/stage5-ui-navigation.md'],
 },
 {
  title:'Stage 4 security and long sessions',kind:'Development candidate',date:'2026-11-04',
  changes:['Hardened proxy and frame behavior, reduced retained work, and improved recovery and cleanup across long sessions.',"Improved cleanup of canceled requests, closed tabs and stale document resources.","Bounded storage, caches and diagnostic histories to support long-running sessions."],
  sources:['docs/stage4-hardening.md'],
 },
 {
  title:'Stage 3 website compatibility',kind:'Development candidate',date:'2026-11-03',
  changes:['Improved resource loading and script compatibility with a dedicated regression candidate.',"Preserved document, stylesheet and script loading order across the proxy.","Expanded compatibility for redirects, relative resources, JavaScript modules, Fetch and XMLHttpRequest."],
  sources:['docs/stage3-compatibility.md'],
 },
 {
  title:'Stage 2 Wisp management',kind:'Development candidate',date:'2026-11-02',
  changes:['Added relay management, connection diagnostics, and more control over endpoint selection and failover.',"Added Automatic and Manual relay selection.","Added a manual preferred endpoint and configurable fallback behavior.","Added custom Wisp endpoints, individual relay checks, and sequential Test All.","Added HTTPS validation, WebSocket connection timings and a copyable connection history."],
  sources:['docs/stage2-wisp-management.md'],
 },
 {
  title:'Stage 1 proxy reliability',kind:'Development candidate',date:'2026-11-01',
  changes:['Improved transport initialization, recovery, and relay failover. Recorded browser verification limits before promotion.',"Preserved proxy navigation on relay failover and bounded request recovery.","Protected in-flight state and kept unsafe request methods out of automatic retry."],
  sources:['docs/stage1-reliability.md','docs/stage1-browser-validation.md'],
 },
 {
  title:'Logo, browser favicon and elastic input',kind:'Development milestones',
  changes:['Added logo choices and previews, and selected browser favicon contrast from the browser’s color preference.','Refined slider dragging, symmetrical boundary overscroll, and mouse and trackpad input. Added a dismissible trackpad compatibility notice.',"Added Automatic logo selection and browser-aligned favicon contrast.","Added separate Elasticity and Bounce-Back Strength sliders.","Fixed elastic scrolling at both boundaries and slider gestures at the ends of their ranges.","Added a touchpad compatibility notice with an acknowledgment and opt-out."],
  sources:['test-results/logo-customization-verification.json','test-results/browser-favicon-verification.json','test-results/slider-drag-verification.json','test-results/bottom-overscroll-verification.json','test-results/scrolling-warning-verification.json'],
 },
 {
  title:'UI improvements and custom scrollbar finalization',kind:'Recorded release',version:'1.3.4',date:'2026-10-29',
  changes:['Published on October 28, 2026, with follow-up fixes under the same version on October 28–29.','Refined field focus, tab dragging, Settings alignment, and custom scrollbar behavior.','Added bookmark previews, automatic website icons, context-menu bookmark actions, and URL completion when the scheme is omitted. Added opt-in custom scrollbars for proxied pages.',"Added bookmark previews and automatic website-icon detection.","Added Add Bookmark in the bookmark-bar context menu.","Accepted scheme-free website addresses when creating bookmarks.","Added an experimental website scrollbar preference independent of the interface."],
  sources:['test-results/github-push-verification.json','test-results/release-1.3.4-verification.json','test-results/bookmark-menu-verification.json','test-results/bookmark-icons-verification.json','test-results/page-scrolling-verification.json'],
 },
 {
  title:'Curved scrollbars and Settings navigation',kind:'Verified build',version:'1.3.3',
  changes:['Verified curved SVG scrollbar geometry and refined panel corners, appearance controls, and overflow navigation in Settings.'],
  sources:['test-results/curved-scrollbars-verification.json','test-results/scrollbar-navigation-verification.json'],
 },
 {
  title:'Settings and Quick Access overhaul',kind:'Recorded release',version:'1.3.2',date:'2026-10-27',
  changes:['Moved tab cloaking into Appearance, improved single-key Panic shortcuts, and added richer bookmark management.','Introduced Settings search stars and Quick Access controls backed by shared preferences.',"Added matching Settings search expansion and closing animations.","Placed Quick Access below the General preferences.","Placed favorite stars immediately beside the setting names and revealed unstarred stars on hover or keyboard focus.","Excluded read-only About, version, and diagnostic content from favorites.","Kept favorites synchronized between Settings search, Quick Access, and their original controls.","Improved the hierarchy of Settings section headings without enlarging setting labels."],
  sources:['docs/settings-quick-access.md','test-results/void-iii-1.3.2-verification.json','test-results/settings-typography-verification.json'],
 },
 {
  title:'Branding, privacy and motion refinements',kind:'Development milestones',
  changes:['Refined appearance previews, motion and host-tab identity. Added privacy controls, including Panic Key actions and optional about:blank opening.','Improved the search selector and integrated the supplied light and dark logos.',"Added editable host tab title and favicon presets, plus favicon upload.","Added general and address-bar font choices.","Added theme-independent accent presets and a custom color picker.","Added separate global animation speed and Reduce Motion controls.","Added Panic Key actions for Home, host navigation and browser-tab handling."],
  sources:['docs/animation-favicon.md','docs/privacy-testing.md','docs/logo-sources.md','docs/search-dropdown-logo.md'],
 },
 {
  title:'Website icons, loading and custom search',kind:'Development milestone',date:'2026-10-19',
  changes:['Added site favicon discovery and caching, a website loading overlay, and custom search engine templates and shortcuts.',"Added custom search engine definitions and address-bar search preferences.","Added a loading display that tracks the current proxied website."],
  sources:['docs/tab-icons-loading-search.md'],
 },
 {
  title:'Tab layouts, Settings search and Paper',kind:'Development milestone',date:'2026-10-18',
  changes:['Moved horizontal tabs above the toolbar, added compact Settings search, and shared accent-derived Paper theme colors.','Refined Double-V branding and JavaScript compatibility.',"Added horizontal and vertical tab layouts.","Added the Paper theme with accent-derived surfaces."],
  sources:['docs/interface-refinement.md','docs/javascript-compatibility.md'],
 },
 {
  title:'Standalone compatibility and verification',kind:'Verified build',version:'1.2.0',date:'2026-10-17',
  changes:['Verified the self-contained HTML build with bundled assets, libcurl.js and Wisp, including direct local-file startup.','Improved document and script rewriting and preserved non-stylesheet metadata used by websites.','Published to the project repository on October 19, 2026.'],
  sources:['docs/compatibility-update.md','docs/standalone.md','docs/standalone-testing.md','test-results/final-artifact.json'],
 },
 {
  title:'Standalone edition',kind:'Development milestone',date:'2026-10-16',
  changes:['Recorded the browser verification of the portable HTML edition, with embedded assets, fonts, application source and the document proxy.'],
  sources:['docs/standalone.md','docs/standalone-testing.md'],
 },
 {
  title:'Earliest recorded hosted browser build',kind:'Development milestone',date:'2026-10-12',
  changes:['Recorded Chromium verification of the hosted browser shell using the service worker, Scramjet, Epoxy, and a Wisp relay. The record covers the interface, browser navigation, and settings utilities.'],
  sources:['docs/testing.md','README.md'],
 },
];
