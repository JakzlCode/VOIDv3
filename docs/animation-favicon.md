# UI motion and host favicon update

The existing application and its self-contained `VOID-III.html` build are retained. Settings storage, themes, profiles, the proxy runtime, and the original logo images are unchanged.

## Motion

`public/motion.css` defines 120 ms, 200 ms, and 300 ms tokens and one easing curve. Existing hover/menu/panel/theme tokens are aliases, and Appearance's animation-speed setting scales the timings. Its default is 90%; saved choices remain unchanged. `public/motion.js` reads those same tokens for Web Animations.

The system covers switches, buttons, checkbox/radio indicators, slider feedback, input focus, custom dropdowns and chevrons, Settings search, category fades, stars, Quick Access lists, conditional Settings sections, tab selection/open/close/reorder, the mobile sidebar, bookmark lists, dialogs and backdrops, Quick Settings, context menus, tooltips, notifications, and loading overlays.

Popups become inert immediately and finish their exit before removal. Reopening cancels a pending exit without allowing its old completion callback to hide the new state. Dialog confirmations commit their result immediately, while visual cleanup finishes afterward. Conditional sections use measured heights only during their transition; slider positions and setting values are never animated or delayed. Category changes fade without moving controls.

Tab and bookmark reordering keep existing nodes and animate their position change. Search-engine switches also keep their original inputs/thumbs when enabled/disabled, instead of rebuilding the list and skipping the transition. Unchanged Quick Access controls retain their state and focus. Animations use explicit properties; no blanket `transition: all` rule is added.

Both the system's `prefers-reduced-motion` preference and VOID III's Reduce motion setting disable nonessential CSS and JavaScript animation. Changing that preference also completes any active application animation safely.

## Logo customization

Appearance → Logo offers Automatic (Theme-Based), White, Black, Light Purple, and Dark Purple. All four PNG sources are the supplied artwork, with no recoloring or redrawing. Automatic prefers a contrasting purple asset for purple accents, uses white for Midnight, and falls back to white or black when contrast requires it; custom surfaces use their composited background color. Manual selections override theme matching.

One resolver supplies navigation, Home, Credits, and every existing branding image. Each theme preview uses its own theme in Automatic mode and the selected asset in manual mode. A reusable selector supports both Appearance and starred Quick Access, with one saved preference and Reset to Automatic. Fixed option previews keep their original colors.

All variants and square favicon derivatives are embedded in the standalone file. Initial favicon links are created from the saved selection at startup, rather than briefly loading a hardcoded white variant. Default host favicons follow the selected logo, while custom/preset cloaking icons and their titles retain priority. Website tab icons remain independent. Focused Node tests use DOM fixtures for preview and host-link updates; this update has not been tested in a real browser because local-file browser access was denied earlier in the session.

## Actual browser favicon

The previous host favicon directly reused the application's 1433 × 1098 PNG as its tab icon. Unlike an in-page image using `object-fit: contain`, that declaration supplied no square canvas to preserve the intended proportions in the browser's favicon slot.

`scripts/favicons.mjs` derives the icon from the exact existing white/black application PNGs. It measures their visible bounds, applies one uniform scale, and centers the original pixels inside a transparent square. It produces a square SVG containing the unchanged original PNG plus explicit 16 × 16, 32 × 32, and 48 × 48 PNG fallbacks. No older mark or replacement drawing is used.

The initial HTML and the runtime host-tab appearance controller use the corrected icon set. Theme-dependent branding changes update the default favicon only. Other cloak presets and uploaded icons replace the entire default icon set and remain selected across theme/settings changes and reloads. Restore default brings back the corrected icon set. Website favicons inside VOID III's own tabs continue through their separate existing path.

The standalone builder embeds all these assets, so the favicon and UI work directly through `file://` without separate application files.

## Bookmark actions

Right-clicking the bookmarks bar retains the full browser menu (navigation, Home, Settings, page address, and tab actions) and groups Add Bookmark, Manage Bookmarks, Hide Bookmarks Bar, and Bookmark current page between separators, without a section title. Individual bookmark menus retain their open, edit, reorder, and remove actions and include the same add/manage section. The bar also has a trailing Add Bookmark button in both orientations; it uses the existing editor and its automatic-icon checkbox and a labeled Bookmark Preview. The bar is keyboard-focusable for Context Menu / Shift+F10 access. Add/Edit Bookmark accepts bare domains such as `example.com` and adds `https://` on save. Explicit HTTP/HTTPS addresses, paths, query strings, and fragments are preserved; input text is not rewritten while typing.

## Bookmark website icons

Add/Edit Bookmark includes an “Automatically detect website icon” checkbox, enabled by default for new and existing bookmarks. Opting out displays the standard bookmark glyph in the preview, bar, Home page, and manager while retaining stored custom and detected images for re-enabling.

Automatic lookup reuses the proxy’s bounded, cancellable site-icon loader and its origin cache, with `/favicon.ico` as a fallback. Icons discovered in open pages also update matching bookmarks. Successfully decoded small PNGs persist with bookmark data and portable profiles; a changed destination rejects stale results. Unavailable icons use the bookmark glyph. No third-party favicon service is added.

## Verification

Run `npm test`, `npm run build:standalone`, and `npm run test:motion` for the unit suite, standalone regeneration, and the new motion/favicon regression suite. `npm run favicons` regenerates the derived logo assets; it uses the project's existing Playwright browser setup.

Additional existing browser suites exercised UI functionality, layout, starred settings, Settings search motion, search-engine management, branding/configured logo sources, Tab Cloaking/privacy, portable profiles, embedded source downloads, offline fonts, and unavailable browser storage. The final results and sampled animation frames are saved under `test-results/`.

The new regression suite checks actual intermediate animation frames in both directions, immediate setting updates, stable control geometry, keyboard dropdown navigation, rapid reopen/reorder/close, disabled controls, bookmark CRUD/reorder, notification readability/centering, mobile sidebar motion, conditional-section reversal, unchanged controls, reduced motion, exact logo source/proportions, transparent PNG padding, all cloak presets, custom uploads, reset, reload, and offline `file://` operation.

Validation used Chromium on macOS. Native select-menu interiors and browser/operating-system chrome retain their native behavior; application focus, hover, and borders animate normally. Safari and Firefox have not been separately exercised.
