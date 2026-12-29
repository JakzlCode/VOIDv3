# Comparative tests · December 28, 2026

The first two rows of browser timing data describe different milestones. An app can show content before the document finishes loading. Neither milestone establishes a working connection.

## Tested files

- **VOID III 1.5 RC.5** · 6,290,597 bytes · SHA-256 `81d5ae5321b86e3ba79b0c09ae3cc2697b84da3eeaf6890149137330c4dccf59`
- **VOID III 1.4.10** · 9,823,030 bytes · SHA-256 `9ca47b8b67c2c9cb314490d401cf0aa017874e4240cb9d52e486649fce2ed640`
- **GUST 4.0** · 4,996,226 bytes · SHA-256 `ba1c7279b0ff3f9a2254a45ba493d800fa5b577b338106394c4eaf294b8d5bac`

The release handoff identifies 1.5.0-rc.5, revision 5, public label v1.5.0. Its regression log records 825 passes and zero failures. RC.4 supplied the transport baseline. RC.5 consolidates release notes and credits. These figures describe the candidate only.

[VOID III v1.4.10](https://github.com/JakzlCode/VOIDv3/releases/tag/v1.4.10) was published December 13, 2026 at 18:43:38 UTC. We used the original VOID-III.html release asset. It already had Wisp, relay tests, adaptive concurrency, Request Activity, logs and tab controls.

**GUST -** [5e46197](https://github.com/nautilus-os/GUST/commit/5e4619750ddb06948216c98d269bc01a78fa9518) **(December 22, 2026)**. Upstream HEAD at retrieval was 5e4619750ddb06948216c98d269bc01a78fa9518, committed at 18:27:18 UTC. Its index.html displays v4.0 and includes Wisp, Bare v3, Hybrid controls, metrics and update checks.

## Everyday actions from Home

![Home screen timings](.github/media/home-actions.svg)

| Median ms (range) | RC.5 | v1.4.10 | GUST |
|---|---:|---:|---:|
| Create a blank tab | 8.50 (7.90-9.90) | 7.65 (6.70-8.70) | 15.00 (12.80-17.70) |
| Open Settings | 15.85 (13.30-18.50) | 14.35 (11.40-15.70) | 16.75 (15.40-42.80) |

Each action started independently in a fresh 1100 x 680 local frame in Chrome 159. We rotated application and task order, cleared local and session storage and dismissed the first-run scrolling warning when present. After 650 ms we checked for one tab and an enabled control. Timing began at the click and ended when the second tab element existed or the Settings panel had a layout box. Checks ran immediately and then every 5 ms if necessary. All 36 outcomes were still present 200 ms later. These timings exclude final animation and paint. [Raw Home trials](everyday.json)

To reproduce, run everyday.py and open /everyday.html on the dedicated loopback origin at port 18361 with the same private build copies. The original multi-tab and Settings tests are retained below. Their starting states differ from these tests.

**Real website test set:** No sites were run in this sweep. No common authorized relay was established for the three builds. External connections were disabled. No website results were discarded or substituted with local interface timings. The browser was already running, so the startup results do not measure a cold browser launch.

## Results

![Previous release and RC.5](.github/media/upgrade.svg)

![Three-way comparison](.github/media/comparison.svg)

Each cell shows the median followed by the full minimum-maximum range when repeated. Positive reductions favor the candidate. Ratios divide the previous time by RC.5 time. Values below 1 mean a slowdown.

| Workload | RC.5 | v1.4.10 | GUST | Reduction vs v1.4.10 | Old / new time |
|---|---:|---:|---:|---:|---:|
| Standalone download (bytes) | 6,290,597 | 9,823,030 | 4,996,226 | +35.96% | - |
| First contentful paint (ms) | 78.000 (72.000-84.000) | 86.000 (68.000-164.000) | 66.000 (60.000-84.000) | +9.30% | 1.10× |
| Local document load (ms) | 126.500 (115.300-210.200) | 126.550 (121.100-139.100) | 137.100 (123.800-163.800) | +0.04% | 1.00× |
| Open ten blank tabs (ms) | 77.750 (76.200-84.200) | 64.200 (43.300-70.200) | 108.400 (95.000-126.900) | -21.11% | 0.83× |
| Settings click after ten tabs (ms) | 17.300 (15.900-18.200) | 15.300 (6.300-18.900) | 19.900 (11.200-22.200) | -13.07% | 0.88× |
| Scan HTML for inline scripts (ms) | 20.417 (20.175-20.648) | 37.022 (36.756-37.439) | 19.317 (19.032-19.977) | +44.85% | 1.81× |
| Decode UTF-8 (ms) | 0.366 (0.357-0.643) | 0.608 (0.577-1.235) | 1.340 (1.292-1.463) | +39.77% | 1.66× |
| Compute SHA-256 (ms) | 2.634 (2.607-2.737) | 4.097 (4.064-4.173) | 2.090 (2.073-2.202) | +35.70% | 1.56× |
| Gzip estimate (bytes) | 4,168,533 | 6,175,605 | 1,456,195 | +32.50% | - |
| Inline executable script text (bytes) | 1,218,431 | 1,072,341 | 2,118,010 | -13.62% | - |

![File measurements](.github/media/processing.svg)

## Reproduction and limits

**Local browser runs.** Chrome 159.0.0.0 on macOS, 1100 × 680 CSS pixel frames in a background tab. Use the three verified files as private/new.html, private/old.html and private/gust.html. Start python3 lab.py in an isolated copy of this folder. Serve first.html, tabs.html and lab.html in sequence as lab.html at the server root. Save private/browser.json after each sweep as first.json, browser.json and memory.json. Use an empty browser profile. The harness clears local and session storage on its dedicated origin. Each sweep rotates launch order across six rounds. There are no discarded browser runs. Local HTTP disables caching and the test policy blocks external connections. These are embedded document runs, not cold browser launches or direct file opens.

- Sweep 1 measures insertion to iframe load, including loopback delivery. All three address fields had layout boxes at the subsequent check. A first-run dialog may still be visible. Settings dispatch in this sweep is diagnostic only.
- Sweep 2 reads first contentful paint from the child frame’s navigation clock. After dismissing the VOID scrolling warning it dispatches ten blank-tab clicks in one task and checks for eleven tabs after 500 ms. Settings time covers synchronous click handling with those tabs open. All 18 runs produced the expected count and Settings element. These timings exclude subsequent animation and asynchronous work.
- Sweep 3 samples the browser’s approximate JS heap before, during and after the ten-tab workload, closing each added tab 160 ms apart. The 100 ms sampler can miss peaks. A final reading follows a 700 ms wait. Shared heaps, timer throttling and uncontrolled garbage collection prevent per-app memory rankings or leak conclusions.
- Original charts start at zero. Width equals 468 times the unrounded median divided by the largest value in that panel. Size uses exact bytes. Percentage reduction is 100 × (old − new) / old. Browser ranges reflect these six trials only. A 0.05 ms document-load difference is effectively a tie.

**Independent file inspection.** Run python3 measure.py using the interpreter and zlib versions in measurements.json. Each in-memory file gets one warmup and 12 rotated trials. A monotonic clock measures UTF-8 decoding, an HTMLParser scan counting inline script bytes by declared type, and a SHA-256 digest. No script executes in this test. Deferred code stored as text is excluded from the inline count. Gzip level 9 is a packaging estimate. None of these are app startup or web browsing timings.

## Additional local interface tests

Each value is the median in milliseconds with the full range in parentheses. Negative percentages mean less time. All 18 runs reached two tabs and displayed Settings.

| Local test (ms) | RC.5 | v1.4.10 | GUST | Change in time vs v1.4.10 |
|---|---:|---:|---:|---:|
| HTML parsing complete | 68.45 (63.6-103.8) | 81.4 (71.7-108.1) | 121.1 (114.1-144.2) | -15.91% |
| Launch to second tab | 133.5 (125.3-215.4) | 150.35 (134.7-176.8) | 141.2 (133.4-167.9) | -11.21% |
| First new-tab click | 4.1 (3.6-11.2) | 4.2 (3.4-6.7) | 10.05 (9.5-11.4) | -2.38% |
| Open Settings with two tabs | 13.7 (9.2-15.4) | 12.7 (10.3-17.5) | 23.7 (14.1-50.9) | +7.87% |
| First byte from local server | 2.8 (2.7-3.7) | 3.4 (2.8-36.8) | 2.4 (1.8-14.6) | -17.65% |
| Receive the HTML file locally | 34.4 (33.3-63.1) | 49.9 (45.3-56.6) | 29.6 (27.3-40.8) | -31.06% |

![First new-tab click](.github/media/single.svg)

![Local document transfer](.github/media/delivery.svg)

**Method.** Run interactive.py with the same private files and open /interactive.html on the loopback server at port 18359. The [raw results](interactive.json) cover six rotated runs per build in Chrome 159 using 1100 × 680 frames, no cache, fresh local and session storage, and external connections disabled. Each HTML response matched the expected byte count. The browser’s DOM interactive timestamp measures HTML parsing, not app readiness. Local first byte runs from request start to response start. Delivery ends at response end. Both reflect the local test server and browser, not a relay or an external site.

Launch to second tab starts before frame insertion. After load the harness dismisses the scrolling warning if present, checks the tab control, clicks it and verifies two tab elements. This is the first interaction tested, not the earliest possible input. The single-click timer covers synchronous work only. After 400 ms the harness clicks Settings and checks for a layout box on the Settings page or its Appearance selector at up to 10 ms polling intervals. This excludes completion of animations. The original ten-tab workload measured synchronous clicks in a burst. Its Settings measurement covers only click dispatch. Separate sweeps use independent clocks and must not be subtracted to infer an intermediate stage.

Expanded charts use 490 drawing units and one zero-based maximum per panel across all three builds, even in two-way views. All widths use unrounded medians. Labels show times to at most two decimal places. The comparison covers the tested HTML distributions only.

## Feature comparison in text

| Feature | RC.5 | v1.4.10 | GUST |
|---|---|---|---|
| Updates | Signed • stable only | Manual download | Automatic checks |
| Wisp | Default | Supported | Supported |
| Bare v3 | Experimental • setup | Unavailable | Configurable |
| Hybrid | Experimental • setup | Unavailable | Optional • setup |
| Scheduling | Adaptive by tab | Adaptive limits | Adaptive pool |
| Appearance | Themes and fonts | Themes and fonts | Skins and themes |
| Diagnostics | Logs sidebar | Logs and metrics | Browser Metrics |
| Browser tools | Tabs, bookmarks | Tabs, bookmarks | Tabs, Discord client |
| Distribution | Single HTML file | Single HTML file | Single HTML file |

## Controlled transport results for RC.5 only

The release team's separate local validation used restricted Wisp and Bare fixtures, one 72-request batch at each concurrency limit per browser and mode, two logical tabs, and an HTTPS readiness check. Each successful response required HTTP 200 and a two-byte body. Queue, headers and total are batch means in milliseconds from the transport. Headers measure response headers, not a separate first-body-byte measurement. Throughput is completed requests per second. Different limits are separate workloads. Single batches cannot establish a stable speed ranking.

![RC.5 controlled request throughput](.github/media/throughput.svg)

| Browser | Mode | Limit | Queue | Headers | Total | Requests/s | Wisp / Bare | Errors |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| 141.0.7390.37 | bare | 12 | 551.03 | 227.3 | 228 | 50 | 0 / 72 | 0 |
| 141.0.7390.37 | bare | 32 | 232.71 | 468.74 | 469 | 55 | 0 / 72 | 0 |
| 141.0.7390.37 | wisp | 12 | 298.12 | 113.07 | 116 | 100 | 72 / 0 | 0 |
| 141.0.7390.37 | wisp | 32 | 101.65 | 147.16 | 162 | 163 | 72 / 0 | 0 |
| 141.0.7390.37 | hybrid | 12 | 397.06 | 184.5 | 186 | 59 | 38 / 34 | 0 |
| 141.0.7390.37 | hybrid | 32 | 120.7 | 152.51 | 166 | 160 | 56 / 16 | 0 |
| 159.0.8154.59 | bare | 12 | 542.85 | 222.62 | 223 | 52 | 0 / 72 | 0 |
| 159.0.8154.59 | bare | 32 | 226.24 | 461.86 | 462 | 56 | 0 / 72 | 0 |
| 159.0.8154.59 | wisp | 12 | 273.84 | 107.02 | 111 | 105 | 72 / 0 | 0 |
| 159.0.8154.59 | wisp | 32 | 76.55 | 113.85 | 131 | 201 | 72 / 0 | 0 |
| 159.0.8154.59 | hybrid | 12 | 286.75 | 110.51 | 112 | 104 | 36 / 36 | 0 |
| 159.0.8154.59 | hybrid | 32 | 77.83 | 115.09 | 131 | 206 | 55 / 17 | 0 |

- **Chromium** · Bare stream headers 7.4 ms, complete response 441.2 ms. Main-thread task duration over a 650 ms idle window was 0.41 ms (bare), 0.45 ms (wisp), 0.31 ms (hybrid).
- **Opera** · Bare stream headers 5.1 ms, complete response 407.3 ms. Main-thread task duration over a 650 ms idle window was 0.59 ms (bare), 0.64 ms (wisp), 0.41 ms (hybrid).

Both browsers verified the Bare POST body, GET after redirect, cookie, byte range, cancellation after four buffered bytes and complete two-part response. The fixture delays the second part by 400 ms. Hybrid used both routes under controlled conditions. Independent Bare interoperability remains unverified.

**Missing comparisons.** The local browser sandbox denied direct Chromium startup. The embedded alternative lacks CPU throttling and isolated process counters. No common authorized live relay was established for the three builds. Earliest interactive readiness, transport and WebAssembly startup, 4× CPU, process memory, idle CPU, recovery, live sites, sequential browsing, CSS/images, JavaScript, fetch/XHR, streaming and request timing comparisons remain unavailable. No cross-app network speedups or historical substitutes are used.

[Document runs](first.json) · [Tab runs](browser.json) · [Heap samples](memory.json) · [File measurements](measurements.json) · [Chromium validation](chromium.json) · [Opera validation](opera.json)

## Heap observations

Median shared heap estimates in MiB across six runs follow. The sampled maximum excludes the initial reading. GUST had two tab elements left in two runs, so its final value is not comparable. Results include the harness and potentially earlier frames. They do not measure process RAM.

| Build | Before | Ten added | Sampled maximum | After closure | Back to one tab |
|---|---:|---:|---:|---:|---:|
| RC.5 | 46.40 | 38.69 | 43.07 | 38.74 | 6/6 |
| v1.4.10 | 43.76 | 41.99 | 42.84 | 40.61 | 6/6 |
| GUST | 42.07 | 51.62 | 51.62 | Unavailable | 4/6 |

## Additional RC.5 observations

Single observations from the release team's instrumented builds show the first connected status event after navigation. Hybrid can announce a connection before both paths are ready. The lab waited separately for both routes. The Bare stream measurement uses the first non-empty buffer observed by polling. Neither test measures third-party server performance.

| Environment | Wisp connected | Bare connected | Hybrid first connected | Bare first buffered data |
|---|---:|---:|---:|---:|
| Chromium 141 | 1,688 ms | 238.1 ms | 316.7 ms | 7.7 ms |
| Opera GX 159 | 474 ms | 231.2 ms | 252.2 ms | 7.5 ms |
