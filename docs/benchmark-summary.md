# November 24 performance comparison

The baseline was the request-scheduler optimization candidate, SHA-256 `551ca220a4dd13b7bf6937a58a8b108924139f4264f48009bf640c9370e37e8c`. The comprehensive optimization candidate had SHA-256 `be2bcd8ea714bb44bcfdc990f06068f9f4c88717b65a0c15f77c613c089dc8dc`.

Both were measured under the same macOS test conditions. The browser workload waits for a rendered page, scripts, images, and API requests. The five-tab mixed trials ranged from 279.4–333.9 ms before and 252.0–265.4 ms after. Under 4× CPU throttling, they ranged from 838.4–1,102.6 ms and 511.4–936.5 ms. API-heavy runs ranged from 998.3–1,296.4 ms and 539.9–556.8 ms. The startup heap figures are rounded to tenths of a MiB. The cookie counts are per menu observation during five active transfers. These measurements describe these two historical files and this test environment.

The browser harness and local relay fixture are available in [request-scheduler-browser.mjs](../tests/request-scheduler-browser.mjs). With the appropriate comparison build, the fixture and profiles runs can be repeated using:

```sh
node tests/request-scheduler-browser.mjs latest.html local fixture
node tests/request-scheduler-browser.mjs latest.html local profiles
```
