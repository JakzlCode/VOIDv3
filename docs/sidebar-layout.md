# Sidebar toggle correction

The current Stage 5 candidate now has mode-specific sidebar state:

- Vertical tabs: full sidebar or a 60px icon rail. The rail retains actual tab favicons, the active surface, close/audio controls, New Tab, Home and Settings. Titles move to tooltips/accessibility labels. The same tab strip and elements are used; no second tab model/list is created.
- Horizontal tabs: existing compact sidebar visible or completely hidden. The horizontal strip stays at the top and the toggle stays in the toolbar.

Separate saved flags remember vertical collapse and horizontal visibility. Switching modes restores each preference. State normalization handles older/malformed preferences, and partial updates retain the other flag. Appearance synchronization does not overwrite these sidebar flags.

The sidebar now participates in the browser grid at all screen sizes. Removed the old mobile fixed overlay and its inverted `sidebar-collapsed` class, and the conflicting horizontal grid-width rules. Content width follows the grid column without reloading/reparenting the website iframe. Narrow expanded sidebars use a responsive width cap. Grid and padding transitions use existing motion tokens; Reduce Motion/speed zero overrides remain effective.

Icon-only tabs have accessible names and title tooltips. Hidden horizontal sidebars become inert; focus returns to the toggle when necessary. Rail close controls appear on hover/focus, and existing context menus/keyboard actions remain. Audio buttons do not initiate dragging. Drag previews match the favicon-only presentation in rail mode. Existing tab order, active tab, history, audio, navigation, Wisp and fullscreen models were not rewritten.

Modified modules: `public/sidebar.js` (new), `public/sidebar.css` (new), `public/settings.js`, `public/app.js`, `public/index.html`, `public/styles.css`, `public/browser-ui.css`, and the existing audio-button exclusion in `public/tab-drag.js`. The settings-divider cleanup is documented separately in `docs/settings-sections.md`.

Validation: **524 passing tests, zero failures/skips**, including six new sidebar cases and eleven divider/grouping cases. Sidebar cases cover both modes, persistence/migration, independent flags, labels/tooltips, hidden focus handling, tab-state preservation and in-flow responsive/motion styling. Existing drag tests, networking/security tests, navigation, audio/fullscreen, appearance synchronization and stress checks also pass. Standalone artifact verification checks embedded source/WASM and protected releases.

Real browser access remains restricted. Native visual animation, pointer/touch alignment, dark/light rendering and fullscreen during resizing still require manual browser acceptance. Open `candidates/stage5/VOID-III.html` and toggle both modes at desktop/narrow widths; check rail tab selection/closing/reordering, Home/Settings, tooltips, saved states and ongoing website/audio playback.

The original release and Stage 1–4 candidates remain unchanged. Only the authorized Stage 5 candidate is rebuilt. No push or promotion occurred.
