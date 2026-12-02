# Privacy and host-tab controls

The updated `VOID-III.html` remains a self-contained application. No packages or servers were added for these controls. They are in Settings → Privacy & Data; the existing horizontal settings navigation is retained.

## Implemented behavior

**Open in about:blank** opens a new host tab from the button click, copies the pristine embedded application document, and initializes its scripts once in that tab. It uses DOM APIs without changing browser security settings. The new instance has its own proxy, live tab list and event handlers; the opener reference is removed. Initial preferences, bookmarks and saved tab addresses are copied. Its tab list is kept separately in memory so it cannot overwrite the original file's saved tab list. Preferences and bookmarks may use the same browser storage when the browser permits it. Blocked popups and initialization failures produce an error in the original tab.

About:blank does not hide browser history or network traffic. Reloading an about:blank document can discard its generated content; reopen it using the original HTML file. The file remains the durable launch point. Storage access still depends on browser policy.

**Panic Key** is disabled by default, including when migrating a previously configured binding. Choose a binding, select an action, save a valid HTTP/HTTPS destination if required, then enable it. Actions are Navigate to URL, Open URL in New Tab, Close VOID III Tab, and Return Home. Existing optional closing of other VOID III tabs is retained. Test Panic Key performs the selected action immediately. The binding uses the existing shortcut manager; the Keyboard Shortcuts section and Privacy & Data show the same value. Conflicts are rejected, and recording or editing text suppresses Panic Key activation. Clearing the binding disables it. Browser-reserved combinations may still be intercepted.

Navigation leaves the proxy for the saved destination. Popup blockers can prevent opening a destination, especially when the shortcut comes from a proxied frame. JavaScript cannot reliably close a tab it did not open; a refused close produces an explanatory message. No confirmation is added to activation.

**Tab Appearance** changes only the host application's title and icon. It includes the default VOID III identity, all requested application-name presets, Blank/Untitled, custom text, an icon selector, uploads, a live preview and Restore default. Preset icons now use official Google and Microsoft assets embedded from their product asset servers; source URLs, hashes and ownership are recorded in `licenses/standalone/tab-icons-NOTICE.txt`. PNG, JPEG, safely processed static SVG, and browser-decodable ICO images are converted into a 64-pixel PNG before storage. Uploads are capped at 2 MB and decoded dimensions at 4096 pixels. SVG scripts, embedded documents, animation, external resource references and unsupported styling are rejected. Proxied document titles and content remain independent.

## Executed verification

On macOS with isolated Chromium profiles, `node tests/privacy.mjs` passed **15/15** checks with no application runtime errors:

- Direct-file startup, default VOID III identity and Panic Key disabled by default.
- Every requested preset updates the host title and icon URL; custom titles work.
- PNG, JPEG, PNG-containing ICO and safe SVG uploads work; scripted SVG is rejected.
- Identity persists after file refresh, and Restore default restores the V logo.
- Privacy controls remain usable in Paper and at a narrow viewport.
- Shortcut conflicts are rejected; both settings locations reflect the same binding.
- Text editing and binding recording do not activate Panic Key; shortcut and Test button return Home.
- Panic configuration persists and invalid destinations are rejected.
- Simulated blocked popup responses produce errors for both about:blank and the panic action.
- The panic destination opens in a separate host tab.
- About:blank initializes independently, keeps its URL, removes its opener, preserves the original live tabs and saved tab list, and loads real HTTPS content through the proxy.
- The selected host title remains applied while the proxied document retains its own title.
- A script-opened about:blank tab closes successfully; a simulated close refusal is explained.
- The Navigate action leaves for the configured URL without a confirmation dialog.

The blocked-popup and refused-close tests deliberately substitute browser return behavior. They do not establish that every browser policy was reproduced. Real popup creation, real navigation, real proxy rendering and real script-opened tab closure were also executed.

`npm test` passed **19/19** checks, including migration and privacy-input validation. The core standalone browser suite passed **13/13** and lifecycle checks passed **5/5** after integration. Results are in `test-results/privacy-results.json`, `standalone-results.json`, `standalone-lifecycle.json` and `unit.log`.

The updated hosted UI regression run passed its **16 functional checks**. Its final no-console-errors check failed: an HTTPS request through the existing hosted transport encountered a certificate whose validity start was later than the validation time, followed by HTTP 502. Certificate checks were not bypassed. That run is not reported as fully passing; see `test-results/ui-results.json` and `privacy-hosted-regression.log`.

Safari 27.0.1 was manually checked: the file UI rendered, the new Privacy & Data controls appeared, and the final DOM-based launch initialized the full interface while retaining `about:blank` in the address field. A further Safari proxy-navigation action did not execute because automatic approval review hit an account usage limit. Proxy browsing in about:blank was verified in Chromium, not Safari. Native favicon display, panic actions and uploads were not exhaustively tested in Safari. Windows, Linux and Firefox were not tested.

## Rebuild

Developers run `npm run build:standalone` to regenerate the single HTML file. End users open that generated file directly. `npm run test:privacy` runs the focused Chromium checks when a test browser and network are available. The final documentation-only rebuild embeds the same application code along with the updated source archive and notices.

The later compatibility update removes Widgets, adds Control spacing, and replaces all letter monograms. The subsequent requested icon update embeds official product assets. See `docs/compatibility-update.md` for current icon sources and browser checks.
