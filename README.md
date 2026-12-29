<p align="center"><img src=".github/media/black-crest.svg" width="134" alt="Black VOID III crest"></p>
<h1 align="center">VOID III</h1>
<p align="center"><strong>A complete web proxy in just one HTML file.</strong></p>
<p align="center">Open it in your browser, keep your bookmarks, and customize your tabs. You can reopen the interface from your device without visiting a hosted proxy homepage.</p>
<p align="center"><strong><a href="https://github.com/JakzlCode/VOIDv3/releases/download/v1.4.10/VOID-III.html">Download v1.4.10</a></strong> · v1.5 coming soon | <a href="https://voidv3.pages.dev/">voidv3.pages.dev</a> · <a href="https://void-iii.pages.dev/">void-iii.pages.dev</a></p>

<a id="upgrade"></a>
<h2 align="center">From v1.4.10 to v1.5</h2>
<p align="center"><img src=".github/media/size.svg" width="920" alt="36% smaller. Rounded from 35.96%. The file shrank from 9.82 MB to 6.29 MB."></p>

**Target release date: January 1, 2027 (subject to change).**

RC.5 stands for Release Candidate 5. It’s the fifth build being considered for release as v1.5.0. The official release will drop the RC.5 suffix.

Compressing the networking code and sharing embedded assets saves 3,532,433 bytes. You still get the browser and its networking engine in one file.

<p align="center"><img src=".github/media/highlights.svg" width="920" alt="825 passing regression tests, first content 8 ms earlier than v1.4.10 and 864 successful controlled requests."></p>

The first content appeared **9.30% sooner** in the median run. From launch to a second tab, RC.5 took **11.21% less time**. Both versions finished loading the local document in about 127 ms.

<p align="center"><img src=".github/media/evolution.svg" width="920" alt="First content fell from 86 to 78 ms. Launch to a second tab fell from 150.35 to 133.5 ms."></p>

Each timing is the median of six local trials. The 864 successful requests came from separate RC.5 tests in Chromium and Opera GX. [See the measurements and limits](report.md)

<h2 align="center">Getting started</h2>

1. [Download the HTML file](https://github.com/JakzlCode/VOIDv3/releases/download/v1.4.10/VOID-III.html) and open it in your browser.
2. Once connected, type an address or search term. Browsing requires an internet connection and a working relay.

**SHA-256 for the v1.4.10 download**  
<code>9ca47b8b67c2c9cb314490d401cf0aa017874e4240cb9d52e486649fce2ed640</code>

<details>
<summary>What is SHA-256?</summary>

SHA-256 is a cryptographic hashing algorithm that produces a unique-looking 64-character fingerprint for a file. Compare the SHA-256 of your downloaded VOID III file with the published checksum for the same version. Always use a trusted official source for the checksum. A different checksum means the file contents are different.

</details>

### Why is my page not loading?

- Wait until the VOID III status pill (bottom left corner) says it’s ready or connected. Wisp may still be connecting.
- Check your internet connection by opening a page in your regular browser. VOID III requires internet to work.
- In Settings → Advanced, test your servers. They may be temporarily offline or unreachable from your network.
- Bare v3 and Hybrid transport mode need a compatible Bare server for Bare traffic. If you haven’t configured one, choose Wisp Only.
- Some websites restrict proxy traffic even when your connection works.

Still having trouble? [Report an issue](https://github.com/JakzlCode/VOIDv3/issues). Bug reports and feedback help us improve VOID III, and we appreciate every contribution.

<h2 align="center">What’s new in v1.5</h2>

### Manage connections in one place

Import server lists, review duplicates, and test connections in Advanced. VOID tracks relay health, retries failed connections and prioritizes the tab you’re using. Quick Access lets you pin favorite controls across settings sections.

<p align="center"><a href=".github/media/advanced.png"><img src=".github/media/advanced-detail.svg" width="920" alt="Advanced settings showing the default Wisp Only mode and connection status"></a></p>

**Wisp Only** remains the default. Experimental Bare v3 and Hybrid require a compatible, authorized Bare server for Bare traffic. No public Bare servers are included. Hybrid used both routes in local tests. Independent external Bare compatibility remains unverified.

### Find out why a page is slow

The old Logs popup becomes a resizable sidebar. Keep the page in view while you search by severity or connection type. Request Activity separates time spent waiting in line from time spent fetching the response. Developer Mode adds a redacted error summary you can copy.

### Review an update before installing

Stable builds can notify you when an update is available, verify its signature, and check the downloaded file. You can review changes across skipped revisions, back up your settings and replace the file with permission or save a new copy.

<p align="center"><a href=".github/media/update.png"><img src=".github/media/update-detail.svg" width="668" alt="Test update dialog showing backup, download and replacement choices"></a></p>
<p align="center"><em>Isolated updater test. The v1.5.2 notification is simulated. Production checks are disabled in RC.5.</em></p>

**Upgrading from v1.4.10?** Back up your preferences before upgrading. Your browser may keep separate settings for a file saved in a different location.

### Browse and personalize

The candidate supports more JavaScript navigation patterns and streamed responses. Cancelling a stream releases queued work. Choose horizontal or vertical tabs, import fonts and customize shortcuts. Optional Christmas Mode adds snowfall that respects Reduce Motion.

<p align="center"><a href=".github/media/appearance.png"><img src=".github/media/appearance-detail.svg" width="920" alt="Choose the Void, Midnight or Paper theme and a logo"></a></p>

<details>
<summary>Full feature list</summary>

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
- **Keyboard shortcuts.** Set shortcuts for tab actions, tab positions 1-9, navigation, the address bar, Home, Settings, and Panic Key. Apply the Option or Alt preset, reset bindings, and see warnings for conflicts or browser-reserved keys.
- **Custom right-click menus.** Use them in the interface, on supported websites, or turn them off. Edit the layouts for tabs, links, bookmarks, and webpage content with a live preview, drag-and-drop, section dividers, undo, and reset.
- **Website context actions.** Open or copy links and images, copy selected text, and search selected text with your current engine.

#### Privacy, sessions, and data

- **About:blank launch.** Open a separate VOID III instance in `about:blank` from Settings or on startup when the browser allows it.
- **Panic Key.** Set and test a shortcut that returns Home, switches to an internal settings page, opens a destination in the current or a new browser tab, or attempts to close the host tab. Supported actions can also close other internal VOID III tabs.
- **Close confirmations.** Choose whether to confirm before closing multiple tabs or leaving VOID III with eligible website tabs open.
- **Session restore and settings sync.** Save tab addresses between sessions and sync settings automatically when browser storage permits it.
- **Portable profiles.** Export and import supported preferences, bookmarks, and tab addresses between copies of VOID III.
- **Data controls.** Clear navigation history, clear proxied website cookies and storage, or reset browser preferences separately.

#### Connections and performance

- **Transport modes.** Wisp Only, experimental Bare v3 and configured Hybrid. Import server lists, manage duplicates and review cooldowns.

- **Wisp selection.** Let VOID III choose an enabled relay, select one manually, or enable automatic fallback for manual mode.
- **Relay management.** Enable or disable built-in relays, add or remove custom servers, and restore defaults.
- **Relay tests and recovery.** Test one server or all servers, cancel a batch test, and see connection status, test history, timings, and recovery information.
- **Connection diagnostics.** Check the proxy engine and transport, run Test Connection, review recent connection events, and copy diagnostics.
- **Request scheduling.** Choose adaptive or fixed concurrency, set a request limit, and give the active tab priority while background requests keep moving.
- **Request Activity.** See active, queued, completed, and failed requests, recent script responses, and scheduling details.
- **Browser Metrics.** See session stats, connection timings, request counters, page load and rendering timings, and available storage and memory data. Refresh manually or let the panel update while it’s open.
- **Logs.** Review, refresh, copy, and clear the current view of recent app, connection, and script diagnostics.

- **Developer Mode.** Inspect transport activity, filter Logs by severity and copy a redacted error summary.
- **Updates.** Review signed changes, skip with a reminder, export a recovery backup and choose download or supported file replacement.
- **Christmas Mode.** Optional seasonal snowfall with motion controls.

#### Website support and project information

- **Website rendering.** Load HTTP and HTTPS pages in isolated tabs with supported styles, images, fonts, media, nested frames, and scripts.
- **Website interactions.** Use supported forms, redirects, same-page navigation, network requests, and WebSockets. Supported sites can store cookies and use local or per-tab session storage through VOID III.
- **Loading and error feedback.** See when pages are loading, read error messages and HTTP status explanations, and retry or edit the address from the error page.
- **Changelog and credits.** See the current version, read the release history, and find project, font, scrollbar, and dependency credits.
- **Source and licenses.** View component notices and download the standalone source from About & Credits.

</details>

<h2 align="center">VOID III and GUST</h2>

Nautilus OS’s GUST inspired VOID III’s single-file design. GUST offers a smaller download and a built-in Discord client. VOID III focuses on customizing the workspace, managing servers and tracing requests.

**GUST v4.0** ([5e4619750ddb06948216c98d269bc01a78fa9518](https://github.com/nautilus-os/GUST/commit/5e4619750ddb06948216c98d269bc01a78fa9518), December 22, 2026)

<p align="center"><img src=".github/media/distribution.svg" width="920" alt="HTML size in bytes. RC.5 6,290,597, v1.4.10 9,823,030, GUST 4,996,226."></p>

### Starting the app

GUST showed content first at **66 ms**. RC.5 reached a second tab first in the median run. Launch to second tab includes loading the app and verifying that the new tab appeared. The trials overlap, so small differences may vary from run to run.

<p align="center"><img src=".github/media/launch.svg" width="920" alt="First content, local document load and time from launch to a second tab in all three builds"></p>

### Opening a tab or Settings

Each test started on Home with one tab open. RC.5 created a blank tab in **8.5 ms**, compared with **15 ms** for GUST. The previous VOID III release was quickest in both tests.

<p align="center"><img src=".github/media/home-actions.svg" width="920" alt="Median time from Home to a blank tab or the Settings panel"></p>

**Test limits.** These measurements cover the local interface. We couldn’t verify comparable website loading, relay performance, isolated memory use or CPU-throttled results across all three builds.

### Features at a glance

<p align="center"><img src=".github/media/feature-grid.svg" width="920" alt="Updates, transport modes, scheduling, customization, diagnostics, browser tools and file formats across all three builds"></p>

RC.5 uses Wisp by default. Bare traffic requires a configured server. Automatic update checks apply to stable v1.5 builds. GUST’s transport options describe the controls in the tested file. External service availability varies.

<details>
<summary>RC.5 only · concurrent requests in the local test lab</summary>

Each bar represents one batch of 72 requests. Hybrid used both routes. No other build ran this fixture, so these results cannot establish a speed advantage over another app.

<p align="center"><img src=".github/media/throughput.svg" width="920" alt="Requests per second for Wisp, Bare and Hybrid with two concurrency limits in two browsers"></p>
</details>

[Complete benchmark report and raw results](report.md) · [Historical comparisons](docs/gust-benchmark.md)

<h2 align="center">How it works</h2>

Your browser runs the interface and networking code from the HTML file. A relay connects to the requested site. VOID III processes the response and displays it inside a tab. A local copy removes the need to reach a homepage first. Device policies and network restrictions can still affect access.

<h2 align="center">Compatibility and limits</h2>

YouTube may require verification. Some commercial sites, protected media and WebRTC features work only partially. Relay availability varies. Bare operators can read content and credentials. Use only servers you trust and are authorized to use. [Compatibility, privacy and update limits](compatibility.md)

<h2 align="center">Roadmap</h2>
<p align="center"><img src=".github/media/rust-roadmap.svg" width="602" alt="Coming in v1.6 - Powered by Rust"></p>

<p align="center"><img src=".github/media/roadmap.svg" width="820" alt="Planned releases. v1.5: Hybrid transport, automatic updates, compatibility and performance. v1.5.1: more portable formats. v1.5.2: open local HTML files. v1.6: Rust backend."></p>

<h2 align="center">Credits and license</h2>

- **JAKZL - Creator and main developer** of VOID III.
- **SupremeWaffle42 (sw42) - Rust backend developer** for the planned v1.6 release.
- **Nautilus OS - GUST inspiration and attribution.** [GUST](https://github.com/nautilus-os/GUST) inspired the standalone architecture.
- **Mercury Workshop** provides Wisp and upstream components used by the hosted Scramjet and Epoxy edition. **ading2210** provides libcurl.js, and the Acorn contributors provide the JavaScript parser. [Component notices](licenses/dependencies.md) · [Standalone notices](licenses/standalone/NOTICE.txt)
- **cbolson** created the scrollbar reference. The standalone notices credit the Chromium overscroll work. [CodePen](https://codepen.io/cbolson/pen/vELrOPz) · [Scrollbar license](licenses/standalone/cbolson-scrollbar-LICENSE.txt)
- **Type and artwork.** Bundled Fontsource families retain their individual font licenses. SF Pro comes from the device. Search and product marks belong to their respective owners. The Rust logo is reproduced unchanged courtesy of the Rust Foundation under CC BY 4.0. [Font licenses](public/assets/fonts) · [Rust logo policy](https://rustfoundation.org/policy/rust-trademark-policy/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

VOID III’s original source by JAKZL is licensed under AGPL-3.0-only. The standalone file offers its corresponding source and notices in **About & Credits**. [LICENSE](LICENSE)
