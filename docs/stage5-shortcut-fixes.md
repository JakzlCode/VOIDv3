# Stage 5 — Shortcuts, request status and Quick Access fixes

November 6, 2026. Updated candidate: `candidates/stage5/VOID-III.html` (v1.3.4).

## Changes

1. **Idle status:** Initialized request counts of zero now show **Ready**, even if a page's loading flag has not yet cleared. Active/queued requests still show their actual available counts. Unknown measurements remain unavailable; disconnected/connecting/recovering states retain their priority. An idle counter no longer prefixes connection errors with “Ready”. Browser Metrics counters are unchanged.
2. **One shortcut preset:** Removed Apply Default Shortcuts. The remaining button and confirmation say **Apply Option-Based Shortcuts** on macOS and **Apply Alt-Based Shortcuts** on Windows/Linux. Its assignments use the Alt modifier, not Command/Control. Focus Address Bar and Open Home remain manually configurable but are omitted from preset assignment and preview. Existing assignments for those actions and Panic are preserved, and conflicts with them prevent applying the preset. Confirmation, persistence, editable bindings and Tab 9 remain supported.
3. **Scrollbar clearance:** The shortcut list and confirmation preview share a modest responsive right-side gutter. Long labels/key combinations can wrap. Below 300px of actual list width, labels move above the key/reset controls, preserving usable controls without horizontal overflow. Existing custom scrollbar code is unchanged.
4. **Panic alignment:** Every Keyboard Shortcuts row now has the same label/key/Reset columns, retaining the existing 138px desktop key-field width. Removed the extra Panic X button and mismatched placeholder columns. Privacy and its Quick Access Panic controls also use one Reset icon, routed through the same clearing function.
5. **Reset means clear:** Every individual Reset calls `setShortcut(action, null)`, including from Quick Access and Privacy. It never restores a preset. Labels immediately become **Not set**, the shared dispatcher stops recognizing the old binding, and the cleared state persists. Resetting Panic also disables it through existing validation without deleting its configured destination. Other assignments remain unchanged.
6. **Favorite visibility:** Two old CSS rules pinned stars open: selected `aria-pressed=true` and ordinary pointer-created focus. Selection now controls only color/fill. Native hover controls pointer visibility; a shared input-method tracker allows keyboard focus to reveal the relevant row's star while pointer focus does not pin it. Touch access remains available, including switching between touch and mouse. There are no arbitrary hide timers or forced blurs. The tracker is installed once per Settings view and cleans up its listeners. Favorites, search-result stars, Quick Access and storage continue using their existing state and handlers.

The universal Settings divider rule, theme/accent styling, motion tokens and reduced-motion handling are preserved. No proxy backend, Wisp transport, website renderer, navigation, scrollbar physics or scheduler implementation was changed. The existing hosted `engine/keys.js` symlink still points to the approved shared frontend shortcut module.

## Modified source

- `public/request-status.js`
- `public/app.js`
- `public/keys.js`
- `public/shortcuts.js`
- `public/settings-view.js`
- `public/privacy-settings.js`
- `public/settings.css`
- `public/setting-star-interaction.js` (new)

The existing Quick Access implementation uses the shared Reset function; no duplicate shortcut manager or favorite store was added.

## Tests and packaging

- Before changes: `npm test` — **554 passed, 0 failed, 0 skipped**.
- Focused: `node --test tests/stage5-shortcut-fixes.test.mjs` — **20 passed, 0 failed, 0 skipped**.
- Final full suite: `npm test` — **574 passed, 0 failed, 0 skipped**.
- The new tests exercise idle/active/unavailable counts, stale metric protection, both platform labels, preset exclusions/conflicts, saved manual assignments, all shortcut resets, actual dispatcher behavior before/after reset, Panic disabling, Quick Access reset wiring, favorite persistence, mouse/keyboard/touch modality and listener cleanup. Layout and reduced-motion rules have structural coverage, not visual verification.
- Updated the previous Stage 5 and section-preservation assertions only where this specification superseded them. The standalone integrity checks now expect the alternate preset's platform-dependent label.
- Updated `tests/settings-stars.mjs` for hover-only favorites and keyboard/touch behavior. It now targets the Stage 5 candidate by default; `VOID_STANDALONE_FILE` can select another artifact. **This browser-only script was not executed.**
- Rebuilt only `candidates/stage5/VOID-III.html`, with all required frontend assets embedded. Package/WASM/source consistency and protected-file results are in `test-results/stage5-shortcut-fixes/artifact.log` and `test-results/stage5-followup/verification.json`.
- Pre-change frontend and candidate preserved in `backups/stage5-shortcut-fixes/`.
- Original `VOID-III.html`, Stages 1–4 and existing protected backups remain unchanged, verified by the existing SHA-256 checks. Nothing was promoted or pushed.

## Browser verification and limitations

Real-browser testing was not performed because the existing local-file browser access restriction remains in effect. No browser/localhost workaround was used. The passing Node/VM/dialog/event-adapter tests are not proof of pixel alignment or real browser hover/scrollbar behavior.

Manual acceptance:

1. Open `candidates/stage5/VOID-III.html` through `file://`. Keep the original release untouched.
2. Navigate, reload and stop pages. Confirm initialized idle requests show Ready, active requests show measured counts, and uninitialized/unavailable networking does not invent zero counts.
3. Open Keyboard Shortcuts. Check the single platform-named preset, confirm exclusions in the preview, and try conflicts/cancellation. Assign Address Bar/Home manually to verify their independent functionality remains.
4. Assign and Reset several shortcuts and Panic; confirm Not set immediately, no old shortcut activation, and persistence after refresh. Test Reset in General → Quick Access and Privacy as well.
5. Check consistent key/reset alignment, scrollbar spacing and long combinations at desktop and narrow sizes, using light/dark themes and horizontal/vertical tabs.
6. Click stars, leave the row and confirm they fade out while remaining saved. Repeat in search results and Quick Access. Use Tab/Shift+Tab and touch to verify visibility/accessibility, including reduced motion and animation speed zero.

The host browser or operating system can intercept some key combinations. Cross-instance communication, file storage and supported keyboard behavior retain their previously documented browser limitations.
