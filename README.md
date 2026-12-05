<p align="center">
  <img src=".github/media/black-crest.svg" width="148" height="122" alt="Black VOID III crest">
</p>
<h1 align="center">VOID III</h1>
<p align="center"><strong>A complete proxy browser. One HTML file.</strong></p>

<p align="center">
  <img src=".github/media/build.svg" alt="Build version and download metadata">
  <img src=".github/media/standalone.svg" alt="Standalone HTML">
  <img src=".github/media/webassembly.svg" alt="WebAssembly">
  <img src=".github/media/wisp.svg" alt="Wisp">
  <img src=".github/media/development.svg" alt="Active development">
  <a href="LICENSE"><img src=".github/media/license.svg" alt="AGPL-3.0-only"></a>
</p>

<p align="center">
  <strong><a href="latest.html?raw=true">Download VOID III</a></strong> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="#comparison">Comparison</a>
</p>

<h2 align="center">What is VOID III?</h2>

VOID III is a browser-style web proxy you can open from a single HTML file. Enter a web address or search, keep sites organized in tabs, save bookmarks, and customize how the workspace looks and feels.

**JAKZL** created VOID III and is its main developer.

<p align="center">
  <img src=".github/media/screens/home.svg" alt="VOID III home in the Void theme with its address bar, search field and vertical tabs">
</p>

<h2 align="center">Getting started</h2>

1. [Download latest.html](latest.html?raw=true). On the GitHub file view, choose **Download raw file**.
2. Open the file in Chromium or Opera GX. Enter a web address or search in the address bar.
3. Open **Settings → Advanced → Proxy / Wisp Servers** to check the connection. Use the status pill beside Browser Metrics to open Request Activity.

If everything stalls, check for a connected relay in Advanced and try the automatic relay option. If one site fails, try a simple HTTPS page to confirm the connection. Some sites require browser capabilities that a proxied page cannot use. Browser or network policy can restrict WebSockets, local-file access and persistent storage.

<h2 align="center">How it works</h2>

When you open a website, VOID III uses a Wisp relay, a remote server that fetches the site and sends it back to your tab. The interface and networking engine are packaged in the HTML file. You need internet access and a working relay.

<div align="center">

```mermaid
flowchart LR
    A[You] --> B[VOID III]
    B <--> C[Networking engine]
    C <-->|Wisp| D[Relay]
    D <--> E[Website]
```

</div>

[Learn more about the architecture](docs/standalone.md)

<h2 align="center">Features</h2>

**Appearance.** Pick Void, Midnight or Paper, then choose the logo and accent color. Adjust the size and spacing of the interface, control animation and popup blur, and tune how scrolling feels.

<details>
<summary>Appearance screenshots</summary>

<p align="center">
  <a href=".github/media/screens/midnight.png"><img src=".github/media/screens/midnight.svg" width="720" alt="Midnight theme in Appearance settings"></a>
</p>

<p align="center">
  <a href=".github/media/screens/paper.png"><img src=".github/media/screens/paper.svg" width="720" alt="Paper theme in Appearance settings"></a>
</p>

</details>

**Fonts and tabs.** Set separate fonts for the interface and address bar, browse Google Fonts, or import your own. Arrange your internal tabs horizontally or vertically, restore closed tabs, control audio, and open a website fullscreen. You can also edit the title and favicon shown on the host browser tab.

<details>
<summary>Font and tab screenshots</summary>

<p align="center">
  <a href=".github/media/screens/google-fonts.png"><img src=".github/media/screens/google-fonts.svg" width="720" alt="Google Fonts catalog with inline samples"></a>
</p>

<p align="center">
  <a href=".github/media/screens/tab-icons.png"><img src=".github/media/screens/tab-icons.svg" width="720" alt="Tab title and icon controls with a live preview"></a>
</p>

</details>

**Personal controls.** Save and organize bookmarks, add search engines, edit keyboard shortcuts and right-click menus, and star frequently used settings for Quick Access. Set up a Panic Key action or export a portable profile to move supported preferences and bookmarks between copies of VOID III.

<details>
<summary>Personal control screenshots</summary>

<p align="center">
  <a href=".github/media/screens/context-menu.png"><img src=".github/media/screens/context-menu.svg" width="720" alt="Customize Context Menu dialog"></a>
</p>

<p align="center">
  <a href=".github/media/screens/quick-settings.png"><img src=".github/media/screens/quick-settings.svg" width="720" alt="Quick Settings toolbar popover"></a>
</p>

</details>

**Connection tools.** Pick a Wisp server yourself or let VOID III choose one. Test servers in Settings, follow page loads in Request Activity, and use Browser Metrics and Logs to see what happened when a page fails.

<details>
<summary>Connection tool screenshots</summary>

<p align="center">
  <a href=".github/media/screens/browser-metrics.png"><img src=".github/media/screens/browser-metrics.svg" width="720" alt="Browser Metrics panel"></a>
</p>

<p align="center">
  <a href=".github/media/screens/request-monitor.png"><img src=".github/media/screens/request-monitor.svg" width="720" alt="Request Activity panel"></a>
</p>

</details>

<details>
<summary><strong>Full feature list</strong></summary>

#### Browsing and tabs

- **Standalone browsing.** Open VOID III from a single HTML file. The interface and networking engine are bundled, and websites load through a Wisp relay.
- **Startup and new tabs.** Start on Home, use your new-tab preference, restore your previous tabs, or open a custom URL. New tabs can show Home or a blank page.
- **Navigation.** Use Home, Back, Forward, Reload, and the address bar. Each tab keeps its own history, and website links that request a new window can open in a VOID III tab.
- **Address bar and toolbar.** Enter addresses or search terms, choose a simplified or full URL display, and collapse extra toolbar controls or the sidebar.
- **Tab layout and management.** Choose horizontal or vertical tabs, drag to reorder them, duplicate website tabs, reopen closed tabs, or close one, several, or all tabs.
- **Tab audio.** Mute individual tabs or adjust supported audio from 0% to 200% in 1% increments.
- **Fullscreen.** Expand the current website tab and exit using Escape or the on-screen control.

#### Bookmarks and search

- **Bookmark management.** Save the current page or add a bookmark manually. Search, edit, reorder, copy, and remove bookmarks, or open them in the current tab or a new one.
- **Bookmark icons.** Preview each bookmark and use a detected favicon, an icon URL, an uploaded image, or the generic bookmark icon.
- **Bookmark placement.** Access bookmarks from Home or the bookmarks bar. Set the bar vertically or horizontally, or hide it while keeping your bookmarks.
- **Built-in search engines.** Choose Bing, DuckDuckGo, Google, or Brave Search. Switch from Home, the address bar, Quick Settings, or Browsing settings.
- **Custom search engines.** Set an engine name, a URL template, a shortcut prefix, and an icon. Edit, enable, disable, restore, or delete entries where applicable.
- **Search behavior.** Turn address bar search on or off and choose whether searches open in the current tab or a new tab.

#### Themes, fonts, and appearance

- **Themes.** Choose Void, Midnight, or Paper. The theme previews reflect your accent and tab layout.
- **Accent colors.** Pick Purple, Rose, Blue, Sage, or Amber, or save up to three custom accents using the color picker, hex, or RGB values.
- **VOID III logo.** Choose Automatic, White, or Black. Automatic picks a logo color to suit the background.
- **Interface sizing.** Adjust corner radius, interface density, tab width, font size, sidebar width, control height, control spacing, panel spacing, and menu roundness. Reset individual sliders or restore appearance defaults.
- **Font choices.** Set the interface and address bar fonts independently. Choose SF Pro where available, System Default, Inter, JetBrains Mono, Geist, Manrope, DM Sans, IBM Plex Sans, Roboto, or Open Sans.
- **Font Manager.** Import, preview, apply, or remove WOFF, WOFF2, TrueType, and OpenType files, and restore the default font.
- **Google Fonts browser.** Search, filter, sort, and page through the catalog. Preview fonts inline with custom text and size, try them in the interface, and install individual fonts for offline use.
- **Animation and popup blur.** Adjust animation speed, use Reduce Motion, or change the blur behind centered popups and preview it with Test Popup.
- **Scrollbars and elastic scrolling.** Control custom interface scrollbars and experimental website scrollbars independently. Tune the stretch and rebound with Elasticity and Bounceback Strength.
- **Host browser tab appearance.** Set a custom title and favicon, choose a VOID III, Google, Microsoft, or Blank preset, or upload a PNG, JPEG, static SVG, or ICO. Tab Preview shows how it will look in your browser’s color scheme.
- **Appearance sync.** Apply appearance changes to other open VOID III copies when browser storage permits it.

#### Settings and controls

- **Settings navigation.** Browse seven sections, reopen the last section, or search by setting name or related terms and jump to the matching control.
- **Quick Access.** Star supported settings and reorder them in General settings. Changes stay in sync with the original controls.
- **Quick Settings.** Change theme, accent, search engine, bookmark visibility, tab layout, interface density, and motion from the toolbar.
- **Keyboard shortcuts.** Set shortcuts for tab actions, tab positions 1–9, navigation, the address bar, Home, Settings, and Panic Key. Apply the Option or Alt preset, reset bindings, and see warnings for conflicts or browser-reserved keys.
- **Custom right-click menus.** Use them in the interface, on supported websites, or turn them off. Edit the layouts for tabs, links, bookmarks, and webpage content with a live preview, drag-and-drop, section dividers, undo, and reset.
- **Website context actions.** Open or copy links and images, copy selected text, and search selected text with your current engine.

#### Privacy, sessions, and data

- **About:blank launch.** Open a separate VOID III instance in `about:blank` from Settings or on startup when the browser allows it.
- **Panic Key.** Set and test a shortcut that returns Home, switches to an internal settings page, opens a destination in the current or a new browser tab, or attempts to close the host tab. Supported actions can also close other internal VOID III tabs.
- **Close confirmations.** Choose whether to confirm before closing multiple tabs or leaving VOID III with eligible website tabs open.
- **Session restore and settings sync.** Save tab addresses between sessions and sync settings automatically when browser storage permits it.
- **Portable profiles.** Export and import supported preferences, bookmarks, and tab addresses between copies of VOID III.
- **Data controls.** Clear navigation history, clear proxied website cookies and storage, or reset browser preferences separately.

#### Wisp and performance

- **Wisp selection.** Let VOID III choose an enabled relay, select one manually, or enable automatic fallback for manual mode.
- **Relay management.** Enable or disable built-in relays, add or remove custom servers, and restore defaults.
- **Relay tests and recovery.** Test one server or all servers, cancel a batch test, and see connection status, test history, timings, and recovery information.
- **Connection diagnostics.** Check the proxy engine and transport, run Test Connection, review recent connection events, and copy diagnostics.
- **Request scheduling.** Choose adaptive or fixed concurrency, set a request limit, and give the active tab priority while background requests keep moving.
- **Request Activity.** See active, queued, completed, and failed requests, recent script responses, and scheduling details.
- **Browser Metrics.** See session stats, connection timings, request counters, page load and rendering timings, and available storage and memory data. Refresh manually or let the panel update while it’s open.
- **Logs.** Review, refresh, copy, and clear the current view of recent app, connection, and script diagnostics.

#### Website support and project information

- **Website rendering.** Load HTTP and HTTPS pages in isolated tabs with supported styles, images, fonts, media, nested frames, and scripts.
- **Website interactions.** Use supported forms, redirects, same-page navigation, network requests, and WebSockets. Supported sites can store cookies and use local or per-tab session storage through VOID III.
- **Loading and error feedback.** See when pages are loading, read error messages and HTTP status explanations, and retry or edit the address from the error page.
- **Changelog and credits.** See the current version, read the release history, and find project, font, scrollbar, and dependency credits.
- **Source and licenses.** View component notices and download the standalone source from About & Credits.

</details>

<h2 align="center">Comparison</h2>

[GUST](https://github.com/nautilus-os/GUST) inspired VOID III’s single-file design. Both can open websites in tabs from a local HTML file. Here’s how long each took to do a few common things in our tests.

<div align="center">

| What we timed | VOID III | GUST |
| --- | ---: | ---: |
| Address bar ready on first launch | **179.6 ms** | **10,564.2 ms** |
| First connection opens | **674.9 ms** | **10,305.7 ms** |
| One test page finishes loading | **107.2 ms** | **1,764.3 ms** |
| Ten tabs load one at a time | **369.9 ms** | **7,602.1 ms** |

</div>

```mermaid
xychart-beta horizontal
    title "How many times as long GUST took"
    x-axis ["Address bar ready (58.8)", "First connection (15.3)", "Test page loaded (16.5)", "Ten tabs loaded (20.6)"]
    y-axis "GUST time ÷ VOID III time" 0 --> 60
    bar [58.8, 15.3, 16.5, 20.6]
```

These are median times from five trials per app and test. The tests used VOID III v1.4.10 and GUST at commit `acf0c47`, both opened as local files in Chromium. The first connection measures the time from opening the file until it connects to the server that fetches websites. The page and tab results come from controlled tests. Both apps displayed all three real sites when already connected. There were too few timings on the same connection to rank their speed on those sites.

GUST had the smaller download and used less memory at startup. Settings opened in about the same time under simulated CPU slowdown. In a test that checked for 14 images and a page’s styling, VOID III passed five out of five times and GUST passed zero out of five times.

[Full results and test method](docs/gust-benchmark.md) · [Historical VOID III benchmarks](docs/benchmark-summary.md)

```mermaid
xychart-beta horizontal
    title "From file to address bar"
    x-axis ["First launch · Visible · VOID III (84)", "First launch · Visible · GUST (268)", "Repeat launch · Visible · VOID III (80)", "Repeat launch · Visible · GUST (108)", "First launch · Ready · VOID III (179.6)", "First launch · Ready · GUST (10564.2)", "Repeat launch · Ready · VOID III (125)", "Repeat launch · Ready · GUST (9984)"]
    y-axis "Milliseconds" 0 --> 11000
    bar [84, 268, 80, 108, 179.6, 10564.2, 125, 9984]
```

```mermaid
xychart-beta horizontal
    title "Test page loading"
    x-axis ["Simple page · VOID III (58)", "Simple page · GUST (1541)", "Images and styling · VOID III (170)", "Scripts · VOID III (86)", "Scripts · GUST (1924)", "Extra data · VOID III (107.2)", "Extra data · GUST (1764.3)"]
    y-axis "Milliseconds" 0 --> 2000
    bar [58, 1541, 170, 86, 1924, 107.2, 1764.3]
```

GUST had no comparable completion time for the images-and-styling test.

<details>
<summary>See more charts and compare features</summary>

```mermaid
xychart-beta horizontal
    title "Connecting to browse"
    x-axis ["First connection · VOID III (674.9)", "First connection · GUST (10305.7)", "Engine starts · VOID III (212)", "Engine starts · GUST (409)", "Connection check · VOID III (1304)"]
    y-axis "Milliseconds since launch" 0 --> 11000
    bar [674.9, 10305.7, 212, 409, 1304]
```

The built-in connection check timing is available for VOID III only.

```mermaid
xychart-beta horizontal
    title "Loading tabs one at a time"
    x-axis ["1 tab · VOID III (25)", "1 tab · GUST (785)", "2 tabs · VOID III (59)", "2 tabs · GUST (1562)", "5 tabs · VOID III (166)", "5 tabs · GUST (3818)", "10 tabs · VOID III (369.9)", "10 tabs · GUST (7602.1)"]
    y-axis "Total milliseconds" 0 --> 8000
    bar [25, 785, 59, 1562, 166, 3818, 369.9, 7602.1]
```

```mermaid
xychart-beta horizontal
    title "Browser memory use"
    x-axis ["Address bar ready · VOID III (6.49)", "Address bar ready · GUST (4.41)", "400 ms later · VOID III (6.49)", "400 ms later · GUST (4.01)", "With five tabs · VOID III (7.97)", "With five tabs · GUST (9.01)"]
    y-axis "MiB" 0 --> 10
    bar [6.49, 4.41, 6.49, 4.01, 7.97, 9.01]
```

```mermaid
xychart-beta horizontal
    title "Page processing time"
    x-axis ["Simple page · VOID III (41)", "Simple page · GUST (253)", "Scripts · VOID III (33)", "Scripts · GUST (282)", "Extra data · VOID III (40)", "Extra data · GUST (278)"]
    y-axis "Milliseconds" 0 --> 300
    bar [41, 253, 33, 282, 40, 278]
```

```mermaid
xychart-beta horizontal
    title "Standalone download size"
    x-axis ["VOID III (9.82)", "GUST (3.82)"]
    y-axis "MB" 0 --> 10
    bar [9.82, 3.82]
```

<div align="center">

| Feature | VOID III | GUST | Hosted Scramjet | Hosted Ultraviolet |
| --- | --- | --- | --- | --- |
| Open a standalone HTML locally | Built in | Built in | Hosted setup¹ | Hosted setup¹ |
| Tabs, bookmarks and tab audio | Built in | Built in | Depends¹ | Depends¹ |
| Custom search and editable shortcuts | Built in | Built in | Depends¹ | Depends¹ |
| Theme presets and custom accents | Built in | Partial² | Depends¹ | Depends¹ |
| Horizontal and vertical tab layouts | Built in | Unverified | Depends¹ | Depends¹ |
| Google Fonts browser and local font imports | Built in | Unverified | Depends¹ | Depends¹ |
| Context menu editor and starred settings | Built in | Unverified | Depends¹ | Depends¹ |
| Curved interface and optional site scrollbars | Built in | Unverified | Depends¹ | Depends¹ |
| Request monitor and browser metrics | Built in | Built in | Depends¹ | Depends¹ |
| Relay selection and diagnostics | Built in | Built in | Depends¹ | Depends¹ |
| Loading priority for the active tab | Built in | Partial³ | Depends¹ | Depends¹ |

</div>

¹ Scramjet and Ultraviolet are proxy engines. These tools usually run on hosted sites. The features you see depend on the site you use. [Scramjet](https://github.com/MercuryWorkshop/scramjet) · [Ultraviolet](https://github.com/titaniumnetwork-dev/Ultraviolet)

² GUST exposes appearance controls, including font size and skins. ³ GUST lets you adjust how much loads at once and stops pending loads when you switch tabs. Availability reflects the pinned standalone build and upstream documentation. [GUST](https://github.com/nautilus-os/GUST)

</details>

<h2 align="center">Roadmap</h2>

<p align="center">
  <img src=".github/media/rust-roadmap.svg" alt="Coming in v1.5 · Powered by Rust">
</p>

**sw42** is developing the Rust backend for VOID III. The v1.5 goals are to process page requests faster, use less memory and stay responsive on lower-end devices while keeping the single-file download and customization options.

The current build uses JavaScript and libcurl/WebAssembly for networking.

<details>
<summary>Build from source and run tests</summary>

Install Node.js 22.13 or later, npm, tar and xz.

```sh
npm ci
npm test
npx playwright install chromium
npm run build:candidate -- --latest
npm run test:version:browser -- --candidate-only latest.html
```

The candidate build validates the standalone assets and version, mirrors the validated build to `latest.html`, and refreshes the README build badge. Set the version in `package.json` and record the release in `public/changelog-history.js`.

<div align="center">

| Path | Contents |
| --- | --- |
| `public/` | Interface, settings and static assets |
| `standalone/` | Networking, scheduling and rendering for the single-file build |
| `engine/` and `server/` | Hosted development engine and loopback servers |
| `scripts/` and `tests/` | Packaging, version checks and test fixtures |
| `licenses/` and `docs/` | Component notices, upstream source and documentation |

</div>

For hosted development, run `npm run licenses` and `npm start`, then open `http://localhost:3000`. The engine listens on the next port. [Standalone documentation](docs/standalone.md)

</details>

<h2 align="center">Credits and license</h2>

- **JAKZL** created VOID III and is its main developer.
- **sw42** (SupremeWaffle42) is developing the Rust backend for v1.5.
- **Nautilus OS and GUST** inspired the standalone architecture. [GUST](https://github.com/nautilus-os/GUST)
- **Mercury Workshop** provides Wisp and upstream components used by the hosted Scramjet and Epoxy edition. **ading2210** provides libcurl.js, and the Acorn contributors provide the JavaScript parser. [Component notices](licenses/dependencies.md) · [Standalone notices](licenses/standalone/NOTICE.txt)
- **cbolson** created the scrollbar reference. The standalone notices credit the Chromium overscroll work. [CodePen](https://codepen.io/cbolson/pen/vELrOPz) · [Scrollbar license](licenses/standalone/cbolson-scrollbar-LICENSE.txt)
- **Type and artwork.** Bundled Fontsource families retain their individual font licenses. SF Pro comes from the device. Search and product marks belong to their respective owners. The Rust logo is reproduced unchanged courtesy of the Rust Foundation under CC BY 4.0. [Font licenses](public/assets/fonts) · [Rust logo policy](https://rustfoundation.org/policy/rust-trademark-policy/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

VOID III’s original source by JAKZL is licensed under AGPL-3.0-only. The standalone file offers its corresponding source and notices in **About & Credits**. [LICENSE](LICENSE)
