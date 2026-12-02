# Stage 5 frontend refinements — November 6, 2026

Candidate: `candidates/stage5/VOID-III.html` (v1.3.4). Not promoted or uploaded.

## Requested improvements

1. **Implemented — modern DuckDuckGo.** The built-in search uses `https://duckduckgo.com/?q=[query]`. Exact legacy built-in default overrides migrate; user-created templates stay unchanged. Query encoding and selection are preserved. No backend compatibility changes.
2. **Implemented — request counter.** The existing loading label took precedence over available request events. The status now shows the actual active + queued count during loading, seeds from one initial metrics snapshot, and rejects snapshots older than a request event. Hosted engines that do not report queues show only their known active count. Unknown counts say “Requests unavailable”. Rendering on tab changes does not reset global engine counters. These are global handler counts, not per-tab or streaming-download counts.
3. **Implemented — Logs.** A fourth button inside the existing collapsible address controls opens recent engine script diagnostics, script responses, and connection events, plus the existing last application error. Existing snapshots supply all entries; no second logging pipeline or background polling. Refresh, Copy, Clear Logs and Close work. Missing timestamps are labeled. Clear Logs hides matching entries in this view, not the engine's diagnostics; reopening can show them again. URL paths/queries/credentials are withheld from displayed addresses, sensitive header/value patterns are redacted, and text is escaped. Browser Metrics no longer includes script output.
4. **Implemented; browser appearance pending — sidebar animation.** The vertical active-tab surface takes its width directly from the sidebar grid. It no longer reanimates observer measurements using a shorter, trailing width transition. Sidebar grid/padding share the existing panel timing; tab switching retains its normal transform timing.
5. **Implemented; browser appearance pending — collapsed icons.** Shared rail rules center the tab button, 16px favicon/glyph, new-tab action and footer actions using grid alignment, with symmetric padding. Close/audio overlays retain their functionality.
6. **Implemented; browser appearance pending — Appearance Sync spacing.** Description precedes the button, separated using existing setting-row spacing. No new divider.
7. **Implemented; browser appearance pending — BSD notice icon.** Shared external-link styling covers all target-blank Settings links, including embedded license data URLs. Destination and accessible text are unchanged.
8. **Implemented; actual file:// communication unverified — automatic preferences.** Existing settings store/subscriptions drive automatic BroadcastChannel updates and storage-event fallback. Visual fields have individual logical revisions; motion, search registry/selection and shortcut/panic settings are atomic groups. Concurrent independent visual changes merge; concurrent same-field edits converge deterministically. Replayed/older revisions are ignored. New instances request current state; each instance owns one channel/subscription, cleaned up on closing. Only changed values are broadcast during routine updates. Legacy session appearance is migrated once, then current shared preferences take precedence over obsolete snapshots. Profile import adopts the canonical settings store before reload, so imported preferences also synchronize. The import notification defers current-instance Wisp reconfiguration to the already-required reload. The Appearance Sync button remains a manual delivery/retry check, with actual acknowledgment counts. No continuous monitoring or navigation data exchange.
9. **Implemented — Startpage retirement.** Removed built-in engine and unused icon asset. A selected retired built-in migrates to enabled DuckDuckGo, or another enabled engine if DuckDuckGo is disabled. Custom Startpage entries remain valid. Other selections/overrides are preserved.
10. **Implemented; browser appearance pending — Requests/Diagnostics rhythm.** Balanced bottom-bar vertical padding retains 30px Metrics and 28px status controls. Diagnostics action groups use the shared setting-row margin on both sides.
11. **Implemented; browser appearance pending — compact Metrics.** Reduced width (780→700px), dialog padding (22→16px), group padding (14→10px), grid gaps (12→8px), and row padding (5→3px). All numeric/performance/storage/network sections remain. Script details moved to Logs.
12. **Implemented — bookmark heart dialog.** Uses the same Add/Edit Bookmark editor as the manager, prepopulated with the current URL/title/detected icon. Open/Cancel do not change storage. Save retains validation and duplicate checking. Already-bookmarked pages open Edit rather than deleting immediately; heart state derives from the saved store.
13. **Implemented; browser appearance pending — HTTP tooltip gap.** Error explanations now sit 12px from their trigger (previously 7px), retaining viewport clamping, focus handling and shared reveal motion.
14. **Implemented — shortcut presets.** Added opt-in Apply Default Shortcuts and Apply Alt-Based Defaults. Both use one preset definition with platform-aware modifier conversion; address (Command/Ctrl+L or Option/Alt+L) and Settings (Command/Ctrl+, or Option/Alt+,) are included. Alt+Tab is avoided in favor of Alt+Shift+arrows. Conflict dialog precedes applying, confirmation previews replacements, Panic is retained, and recording/customization/reset/persistence continue. Individual Reset uses the chosen preset. Reset All clears assignments. Fresh installations remain unassigned, preserving the established opt-in policy. Host browser/system interception remains possible and unverified.
15. **Implemented; browser appearance pending — quieter links.** Desaturated UI link colors retain measured 4.5:1 contrast against the built-in theme backgrounds; underlines removed, hover/focus remain distinct. Proxied website styles are unchanged.
16. **Implemented; browser appearance pending — external-link reveal.** Reserved inline icon space prevents reflow; opacity/transform reveal only on hover or visible keyboard focus. Shared rule covers Credits including BSD and font notices.
17. **Implemented; real animation assessment pending — common motion.** Address controls, dialogs, sidebar, tooltips and hyperlink reveal use existing motion tokens. Reduced-motion and speed-zero rules remain in effect. Count/preference updates have no decorative delay.

## Changed source files

- `public/app.js`, `public/index.html`, `public/icons.js`
- `public/address-tools.js`, `public/address-tools.css`, `public/request-status.js`
- `public/appearance-sync.js`, `public/instance-appearance.js`, `public/settings.js`, `public/profile.js`
- `public/search.js`; removed `public/assets/search/startpage.svg`
- `public/keys.js`, `public/shortcuts.js`
- `public/settings-view.js`, `public/setting-definitions.js`
- `public/sidebar.css`, `public/browser-ui.css`, `public/settings.css`, `public/controls.css`, `public/color.js`
- `public/components/logs.js`, `public/components/metrics.js`, `public/components/bookmark-editor.js`, `public/components/error-tooltips.js`
- Focused new tests: `tests/stage5-refinements.test.mjs`
- Superseded expectations updated: custom-search, search-icons, search-management, settings, settings-sections, stage5-ui and stage5-followup tests. Existing coverage retained; no skipped tests added.
- Candidate artifact checks updated for the approved Logs control and retired engine expectations.
- Build-generated standalone HTML and embedded corresponding-source archive/notices refreshed.

## Verification

- Before changes: `npm test` — **524 passed, 0 failed, 0 skipped**.
- Final: `npm test` — **554 passed, 0 failed, 0 skipped** (30 new tests).
- Focused tests exercise real preference/shortcut/bookmark/status/log code with controlled channel, storage, dialog and DOM adapters. Existing backend/security/lifecycle/audio/fullscreen regressions remain included. These are not real-browser tests.
- Standalone build and artifact/source/WASM/protected-file checks: see `test-results/stage5-refinements/artifact.log` and `test-results/stage5-followup/verification.json`.
- Earlier intermediate failures were resolved; obsolete Startpage/manual-only synchronization assertions now reflect the new specification.
- **Browser tests not performed.** Existing local-file browser access restrictions prevent real-browser validation; no alternate-browser or localhost workaround was used. CSS/control structure checks do not establish visual correctness.
- Original release and Stages 1–4 remain unchanged, verified by protected SHA-256 checks. Existing backups preserved; latest frontend/candidate snapshot is `backups/stage5-refinements/`.
- Proxy/transport/renderer/server implementation, request scheduler, browser-page scrollbar physics, cookies, tabs/audio/fullscreen code, manifests and build scripts remain unchanged. The hosted `engine/keys.js` remains the same symlink to `../public/keys.js`, so it also sees the approved shared frontend shortcut definitions. The artifact checker validates that alias separately from engine implementation files.

## Manual acceptance still required

1. Open the original release and candidate via their distinct `file://` paths. Keep the original unchanged.
2. In the candidate, check Void/Midnight/Paper, vertical/horizontal tabs, expanded/rail/hidden sidebar, narrow/desktop widths, and speed 0/reduced motion. Watch sidebar edges and icon alignment throughout collapse and expansion.
3. Check Requests during navigation, stop/reload, tab switching and connection recovery; compare with Metrics counts. Open Logs, refresh/copy/clear it, and verify no script lists remain in Metrics.
4. Open the exact candidate file twice in the same browser/profile. Change theme/accent/logo/font/layout/search in either instance; verify both update and reload consistently. Existing web tabs, volume, navigation and website sessions must remain separate. Try the manual sync button and read its delivery result.
5. Test the bookmark heart on new/existing bookmarks, cancellation, saving, edits and duplicates. Check both shortcut presets (including conflict/cancel), address/settings actions and Tab 9.
6. Hover/focus Credits/BSD links and HTTP errors; verify spacing, icon reveal, text wrapping and contrast.

Synchronization depends on the browser's origin/storage partition. No guarantee is made across different files, browsers, profiles, private windows or isolated file:// documents. When channels/storage are blocked, local Settings remain functional; a successful API construction alone is not proof that peers can communicate.
