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
  <img src=".github/media/screens/home.png" alt="VOID III home in the Void theme with its address bar, search field and vertical tabs">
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

**Appearance.** Pick Void, Midnight or Paper. Set your accent, logo, fonts, motion and scrollbar style.

<p align="center">
  <img src=".github/media/screens/midnight.png" width="352" alt="Midnight theme in Appearance settings">
  <img src=".github/media/screens/paper.png" width="352" alt="Paper theme in Appearance settings">
</p>

**Fonts and tabs.** Browse Google Fonts or import your own. Choose horizontal or vertical tabs, change their appearance, restore closed tabs, manage tab audio and open a tab fullscreen.

<p align="center">
  <img src=".github/media/screens/google-fonts.png" width="352" alt="Google Fonts catalog with inline samples">
  <img src=".github/media/screens/tab-icons.png" width="352" alt="Tab title and icon controls with a live preview">
</p>

**Personal controls.** Edit shortcuts and right-click menus, star frequently used settings, add search engines, export preferences and configure the Panic Key.

<p align="center">
  <img src=".github/media/screens/context-menu.png" width="352" alt="Customize Context Menu dialog">
  <img src=".github/media/screens/quick-settings.png" width="352" alt="Quick Settings toolbar popover">
</p>

**Connection tools.** Check your connection, see what your tabs are loading and track performance. VOID III gives the tab you’re using priority.

<p align="center">
  <img src=".github/media/screens/browser-metrics.png" width="352" alt="Browser Metrics panel">
  <img src=".github/media/screens/request-monitor.png" width="352" alt="Request Activity panel">
</p>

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

<p align="center">
  <picture>
    <source media="(max-width: 767px)" srcset=".github/media/performance/highlights-compact.svg">
    <img src=".github/media/performance/highlights.svg" alt="GUST took 58.8× as long to get the address bar ready, 15.3× as long to open the first connection, 16.5× as long to load a test page and 20.6× as long to load ten tabs.">
  </picture>
</p>

These are median times from five trials per app and test. The tests used VOID III v1.4.10 and GUST at commit `acf0c47`, both opened as local files in Chromium. The first connection measures the time from opening the file until it connects to the server that fetches websites. The page and tab results come from controlled tests. Both apps displayed all three real sites when already connected. There were too few timings on the same connection to rank their speed on those sites.

GUST had the smaller download and used less memory at startup. Settings opened in about the same time under simulated CPU slowdown. In a test that checked for 14 images and a page’s styling, VOID III passed five out of five times and GUST passed zero out of five times.

[Full results and test method](docs/gust-benchmark.md) · [Historical VOID III benchmarks](docs/benchmark-summary.md)

<p align="center">
  <img src=".github/media/performance/startup.svg" width="352" alt="Time for the app to appear and the address bar to be ready">
  <img src=".github/media/performance/website.svg" width="352" alt="Time for four test pages to finish loading">
</p>

<details>
<summary>See more charts and compare features</summary>

<p align="center">
  <img src=".github/media/performance/connection.svg" width="352" alt="Time to open the first connection and get ready to browse">
  <img src=".github/media/performance/tabs.svg" width="352" alt="Time to finish loading one, two, five and ten tabs">
</p>

<p align="center">
  <img src=".github/media/performance/memory.svg" width="352" alt="Browser memory use at startup and with five tabs loaded">
  <img src=".github/media/performance/cpu.svg" width="352" alt="Time spent processing test pages">
</p>

<p align="center">
  <img src=".github/media/performance/size.svg" width="352" alt="Download size in megabytes">
</p>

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
