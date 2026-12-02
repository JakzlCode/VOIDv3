# Stage 5 — Shortcut preview scrollbar and favorite visibility

Updated candidate: `candidates/stage5/VOID-III.html` (v1.3.4).

- **Shortcut confirmation:** The existing scrollable area is now an unpadded outer wrapper, containing an inner definition list. Only the inner list receives the right-side text gutter. The scrollbar retains the outer area's full width and existing geometry; shortcut rows retain their alignment, wrapping and scroll height limit. The popup header, footer, width and confirmation buttons are unchanged.
- **Spacing token:** Moved the existing gutter variable to the shared root scope so the popup, which is outside the Settings layout, can resolve it. The previous Settings-only scope made its padding ineffective there.
- **Favorite stars:** `aria-pressed="true"`, maintained by the existing favorite store, now keeps a star visible and clickable without hovering. Unselected stars still use the existing hover, keyboard-focus and touch rules. Removing a favorite lets the icon fade after mouse exit. Persistence, cross-view synchronization, focus behavior and reduced-motion transitions are unchanged.

## Scope

Only application source files `public/settings.css` and `public/shortcuts.js` changed. Comparing 162 public files with the pre-change backup confirmed that the shortcut module differs only in its preview HTML wrapper. Preset definitions, assignments, reset behavior, confirmation logic, proxy/networking, navigation, audio and other application code were untouched. The universal Settings divider rule remains intact.

Updated regression expectations in `tests/stage5-shortcut-fixes.test.mjs`, `tests/stage5-refinements.test.mjs` and the browser-only `tests/settings-stars.mjs` reflect the requested visibility and inner-container layout.

## Verification

- Baseline `npm test`: **574 passed, 0 failed, 0 skipped**.
- Focused shortcut/refinement tests: **50 passed, 0 failed, 0 skipped**.
- Final `npm test`: **574 passed, 0 failed, 0 skipped**.
- The actual confirmation markup is exercised with its complete preset: one scrollable wrapper, one inner list and every expected shortcut row. CSS checks ensure the wrapper is unpadded and text clearance belongs to the inner content. Existing conflict, cancellation, preset, reset, favorite persistence and keyboard interaction tests remain passing.
- Source-scope verification: `test-results/stage5-star-preview/source-scope.json`.
- Standalone build and package/source/WASM/protected-file checks: `test-results/stage5-star-preview/build.log`, `test-results/stage5-star-preview/artifact.log`.
- Original release, Stages 1–4 and protected backups remain unchanged. Pre-change frontend/candidate saved in `backups/stage5-star-preview/`. Nothing promoted or pushed.

Real-browser testing was not performed under the existing local-file browser restriction. The browser-only star checks were updated but not run. Automated markup/CSS checks are not proof of pixel positioning or scrollbar rendering.

Manual acceptance: open the candidate through `file://`, open the Option/Alt preset confirmation at a height requiring scrolling, and check its right-edge track, text gap and horizontal overflow. In Settings, search results and Quick Access, check hover, saved-favorite visibility, unfavoriting after pointer exit, refresh/navigation persistence, keyboard focus and reduced motion.
