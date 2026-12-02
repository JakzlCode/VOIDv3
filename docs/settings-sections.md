# Settings section layout cleanup

The current Stage 5 candidate uses one separator rule: a thin theme-aware border at the start of each major settings group after the first. Groups have a shared spacing token; the first and last groups have no outer separator.

Changed `public/settings-view.js` to group existing General and Browsing preferences, shortcuts, Privacy data actions, and Advanced diagnostics consistently. Existing Appearance groups, Quick Access, Wisp management and Credits remain logical groups. No controls, IDs, callbacks, values or persistence logic were removed or changed.

Changed `public/settings.css` at the original rule definitions to remove borders from individual controls, shortcut rows, read-only status rows, bookmark lists, Quick Access and server rows. Removed obsolete first/last-row and page-specific separator patches. `public/browser-ui.css` no longer reintroduces search-engine list borders or Quick Settings row borders. Dropdown/input/button/card/preview/popover outlines remain.

Validation: **518 tests passed, zero failures/skips**, including 11 new checks. The checks render all seven actual Settings category templates, compare every interactive control against the pre-change version, check logical grouping (including Motion/Typography and Advanced), and audit both stylesheets for row-level borders. Earlier proxy, navigation, synchronization, audio/fullscreen and scrolling tests remain passing.

The pre-change Stage 5 file and source files are backed up under `backups/settings-sections-before/`. The updated standalone file is `candidates/stage5/VOID-III.html`; original release and Stage 1–4 candidates remain protected by artifact verification. Browser inspection remains restricted, so dark/light rendering and responsive scrolling still require manual acceptance. No GitHub push or promotion was performed.
