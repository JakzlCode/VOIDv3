# VOID III and GUST performance

The comparison used unmodified standalone HTML files on **November 30, 2026** in Chromium **141.0.7390.37**, with a 1440 × 900 viewport and identical browser options.

- **VOID III v1.4.10**, 9,816,702 bytes. SHA-256 `4a87047f844a5a2a51f7bb349145c2eb3ecf91916f2300b442a70844673c35fe`.
- **GUST**, upstream `main` commit [`acf0c47`](https://github.com/nautilus-os/GUST/commit/acf0c47e66519ee6c17ca9500e79b1687eefa1b5), 3,824,226 bytes. SHA-256 `cd004ce8c5aadab3342352a2abe4972d8d566e5d6c40a1d2fe85aff4f5d16f71`. No release tag was advertised by Git. This is the upstream-recommended `index.html`.

The downloadable publication artifact was repackaged with updated documentation and media. Its distribution badge reports the publication size. The dates, sizes, SHA-256 values and measurements above refer to the files that were actually benchmarked.

## Method

Each condition was attempted 5 times per app, with VOID III then GUST in odd-numbered pairs, GUST then VOID III in even-numbered pairs. Cold starts used a new browser context and no stored site sessions or cache. Warm starts reloaded the same file in the same context. Onboarding was acknowledged via the existing preference in both apps. Both apps were configured to use the same primary Wisp relay with fallback disabled. GUST still runs its built-in background relay probes. The renderer and app source were unchanged.

First contentful paint can include a startup screen. Address readiness required the input to accept pointer interaction and the application to finish its corresponding UI initialization. Startup networking initialization uses the existing VOID III WebAssembly promise and GUST's curl initialization log. The connection row measures elapsed time from opening the file to the first successful WebSocket upgrade at the selected endpoint. It includes the time the app waited before attempting the upgrade. † VOID III signals transport readiness after an automatic HTTPS validation. GUST constructs its transport session before its relay checks and has no equivalent startup HTTPS validation milestone. Successful real navigation is reported separately.

The standalone startup pass used a public relay. Its initial Example Domain text marker missed content captured in the frame, so those observations establish rendering without comparable timings. A separate warm live pass used Example Domain, httpbin and Example.org with five alternating trials per app. Live timing ends when known page text appears in a visible frame. The warm pass reuses one initialized tab per app and uses a different target URL query per trial. Reported warm timings require outgoing traffic to the configured relay during navigation. The route-unverified measurements also appear as practical observations. GUST emitted too few confirmed same-relay samples to rank live navigation speed on these destinations. The fixture pass redirected the configured primary WebSocket to one loopback Wisp server for both applications. It forwarded VOID III's real TLS health check and served a fixed test hostname. Fixture requests used unique URLs and no-store responses. Workloads included static HTML, CSS and 14 images, ten deferred scripts, and ten JSON API calls. The PNG/CSS run is separate from the exploratory SVG/CSS run. The fixture deadline was six seconds and the warm live deadline was eight seconds. First content means the fixture's uniquely tagged heading became visible. Completion additionally required the fixture's own assertions for the requested images, styles, scripts or API results. The reported medians use completed trials and the accompanying numerator shows how many completed. Infrastructure setup checks and the early marker calibration are outside the reported trials.

For the tab test, tabs loaded one at a time in the foreground. The cumulative time sums page completion measurements and excludes new-tab control time. GUST cancels in-flight work in the tab being left, so concurrent background-tab completion is not directly comparable. Tab switching uses the first loaded tab and checks for rendered content after selection. Settings latency times a real click until the settings surface is visible under 4× Chromium CPU throttling. The cold idle counter is a snapshot 400 ms after each app's ready milestone. Heap, task duration, node and event listener counts use Chromium CDP on the page target. They can include retained previous documents and may omit separate render processes. They do not measure total system RAM or CPU utilization. The two products' startup gates differ, so ready and idle counters describe their observed states at those gates.

## Results

Figures are median and min–max across successful observations. A denominator accounts for every scheduled trial. Larger or missing values are retained in the corresponding record.

| Metric | VOID III median (range, n) | GUST median (range, n) |
| --- | ---: | ---: |
| Cold first contentful paint (ms) | 84.0 (76.0–92.0, 5/5) | 268.0 (252.0–620.0, 5/5) |
| Cold address bar usable (ms) | 179.6 (175.8–181.3, 5/5) | 10,564.2 (10,394.2–10,830.4, 5/5) |
| Cold networking initialization signal (ms) | 212.3 (209.3–217.1, 5/5) | 409.3 (366.4–782.8, 5/5) |
| Cold first selected-relay WebSocket upgrade (ms) | 674.9 (582.5–713.5, 5/5) | 10,305.7 (10,139.6–10,503.4, 5/5) |
| Cold VOID III transport ready after HTTPS check (ms) † | 1,304.3 (1,288.9–1,357.0, 5/5) | 0/5 usable observations |
| Warm first contentful paint (ms) | 80.0 (68.0–84.0, 5/5) | 108.0 (68.0–112.0, 5/5) |
| Warm address bar usable (ms) | 125.3 (124.2–128.1, 5/5) | 9,984.2 (9,572.5–10,308.0, 5/5) |
| Warm networking initialization signal (ms) | 161.9 (158.3–165.3, 5/5) | 201.3 (191.2–206.6, 5/5) |
| Warm first selected-relay WebSocket upgrade (ms) | 630.8 (607.7–1,722.9, 5/5) | 9,707.9 (8,604.3–9,798.4, 5/5) |
| Warm VOID III transport ready after HTTPS check (ms) † | 1,233.4 (1,156.3–2,634.7, 5/5) | 0/5 usable observations |
| Example Domain · warm, selected-relay frames observed (ms) | 511.4 (466.0–743.1, 5/5) | 1,968.2 (1,968.2–1,968.2, 1/5) |
| Example Domain · warm, any observed route (ms) | 511.4 (466.0–743.1, 5/5) | 834.5 (474.4–1,968.2, 5/5) |
| httpbin HTML · warm, selected-relay frames observed (ms) | 154.7 (142.6–432.2, 5/5) | 0/5 usable observations |
| httpbin HTML · warm, any observed route (ms) | 154.7 (142.6–432.2, 5/5) | 493.3 (470.1–911.6, 5/5) |
| Example.org · warm, selected-relay frames observed (ms) | 513.9 (466.1–588.7, 5/5) | 1,631.4 (1,631.4–1,631.4, 1/5) |
| Example.org · warm, any observed route (ms) | 513.9 (466.1–588.7, 5/5) | 711.4 (680.4–1,631.4, 5/5) |
| Static fixture heading visible (ms) | 57.4 (52.5–68.6, 5/5) | 1,538.3 (1,290.3–1,676.4, 4/5) |
| Static fixture completion (ms) | 58.4 (53.1–69.1, 5/5) | 1,540.8 (1,292.2–1,678.8, 4/5) |
| Static fixture renderer task time (ms) | 40.7 (38.8–42.7, 5/5) | 253.0 (190.4–285.1, 4/5) |
| Static fixture completion heap (MiB) | 10.44 (10.40–11.06, 5/5) | 5.43 (4.80–6.55, 4/5) |
| PNG and CSS fixture heading visible (ms) | 82.3 (80.8–86.6, 5/5) | 4,098.2 (4,047.8–4,148.5, 2/5) |
| PNG and CSS fixture completion (ms) | 170.4 (155.7–174.9, 5/5) | 0/5 usable observations |
| PNG and CSS fixture renderer task time (ms) | 93.6 (90.8–98.1, 5/5) | 0/5 usable observations |
| PNG and CSS fixture completion heap (MiB) | 8.65 (8.18–8.67, 5/5) | 0/5 usable observations |
| Scripts fixture heading visible (ms) | 85.8 (82.8–87.6, 5/5) | 1,922.4 (1,897.1–1,968.0, 3/5) |
| Scripts fixture completion (ms) | 86.3 (84.4–88.3, 5/5) | 1,924.3 (1,898.8–1,969.9, 3/5) |
| Scripts fixture renderer task time (ms) | 32.8 (32.3–38.5, 5/5) | 282.4 (246.9–359.0, 3/5) |
| Scripts fixture completion heap (MiB) | 12.93 (12.86–13.09, 5/5) | 6.61 (6.10–7.97, 3/5) |
| API fixture heading visible (ms) | 23.7 (23.0–31.3, 5/5) | 765.5 (726.5–2,190.5, 5/5) |
| API fixture completion (ms) | 107.2 (94.1–114.3, 5/5) | 1,764.3 (1,724.5–3,183.3, 5/5) |
| API fixture renderer task time (ms) | 40.1 (35.0–49.2, 5/5) | 277.9 (215.3–490.1, 5/5) |
| API fixture completion heap (MiB) | 13.93 (11.46–13.96, 5/5) | 7.75 (6.79–8.61, 5/5) |
| Original SVG/CSS fixture heading visible (ms) | 45.5 (44.2–93.4, 5/5) | 3,814.8 (3,760.6–4,847.6, 4/5) |
| Original SVG/CSS fixture completion (ms) | 0/5 usable observations | 0/5 usable observations |
| 1 sequential tab load (ms) | 25.5 (24.2–31.3, 5/5) | 785.5 (760.2–819.8, 5/5) |
| Heap after 1 loaded tab (MiB) | 11.65 (11.47–11.70, 5/5) | 8.90 (8.16–8.99, 5/5) |
| 2 sequential tab loads (ms) | 59.2 (56.4–70.3, 5/5) | 1,562.4 (1,507.0–1,635.2, 5/5) |
| Heap after 2 loaded tabs (MiB) | 6.52 (6.47–6.72, 5/5) | 7.49 (6.28–10.14, 5/5) |
| 5 sequential tab loads (ms) | 166.4 (157.9–191.2, 5/5) | 3,818.4 (3,739.3–3,898.2, 5/5) |
| Heap after 5 loaded tabs (MiB) | 7.97 (6.89–9.10, 5/5) | 9.01 (8.01–9.37, 5/5) |
| 10 sequential tab loads (ms) | 369.9 (360.7–412.5, 5/5) | 7,602.1 (7,544.4–7,808.7, 5/5) |
| Heap after 10 loaded tabs (MiB) | 8.17 (7.14–8.57, 5/5) | 10.93 (7.61–12.93, 5/5) |
| Return to first loaded tab (ms) | 91.5 (54.5–101.4, 5/5) | 0/5 usable observations |
| Open settings under 4× CPU slowdown (ms) | 137.7 (135.0–153.5, 5/5) | 142.9 (138.2–163.1, 5/5) |
| Cold ready · JS heap (MiB) | 6.49 (6.43–6.52, 5/5) | 4.41 (3.99–7.80, 5/5) |
| Cold ready + 400 ms · JS heap (MiB) | 6.49 (6.44–6.52, 5/5) | 4.01 (3.61–7.78, 5/5) |
| Cold ready · DOM nodes | 523 (523–523, 5/5) | 6,130 (5,987–6,439, 5/5) |
| Cold ready + 400 ms · DOM nodes | 523 (523–523, 5/5) | 6,131 (4,591–6,441, 5/5) |
| Cold ready · JS listeners | 208 (208–208, 5/5) | 592 (584–629, 5/5) |
| Cold ready + 400 ms · JS listeners | 208 (208–208, 5/5) | 590 (476–627, 5/5) |
| Cold ready · target main-thread time (ms) | 367.8 (337.2–385.3, 5/5) | 998.8 (931.0–1,045.3, 5/5) |
| Cold ready + 400 ms · target main-thread time (ms) | 374.9 (342.7–393.5, 5/5) | 1,037.1 (968.1–1,083.8, 5/5) |

## Scope and limits

The tested live sites and fixture set cannot establish general website compatibility or throughput. Script-heavy completion requires every deferred script to contribute to the marker, and PNG/CSS completion requires matching computed style and decoded images. A timeout can indicate an unmet condition rather than a slow successful load. Background relay probes, public relay variance, browser instrumentation and Chromium's internal scheduling can affect elapsed times. Metrics are from the specified browser and workload. Settings and tab measures include Playwright action and polling overhead. The tests do not establish a comparable relaunch or recovery time after relay loss, total system memory, input-to-paint animation quality, or concurrent background-tab speed.

The November 24 comparison measured two historical VOID III builds. [Historical optimization measurements](benchmark-summary.md)
