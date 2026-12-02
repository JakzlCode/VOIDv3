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
 const minor=seriesStarts.findLastIndex(start=>entry>=start);
 return `v1.${minor}.${entry-seriesStarts[minor]}`;
}
export const changelogHistory=[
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
