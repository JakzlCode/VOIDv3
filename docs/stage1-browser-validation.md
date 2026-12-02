# Stage 1 real-browser validation — partial, promotion held

Validation date: November 1, 2026 (America/Los_Angeles).

**Decision: do not promote yet.** Real Opera GX checks succeeded for startup and basic HTTPS browsing, but the required regression matrix could not be completed. Neither HTML file was edited or rebuilt during this validation.

## Test setup and access limit

Opera GX was available through native UI automation. A new private window was opened, with the candidate and original in separate host tabs at their existing `file://` paths. The regular browsing window and its stored application data were not intentionally modified. No credentials, sign-ins, CAPTCHA challenges or access restrictions were involved.

The normal Opera window became active during testing. An attempt to move continued validation to the isolated in-app browser was rejected: its URL policy permits only HTTP and HTTPS, not `file://`, and the rejection explicitly prohibits alternate-browser, indirect-execution or other workarounds. Browser testing stopped there. No localhost substitute, direct browser protocol or security-setting change was used. The private comparison window was left open.

Evidence below is from actual UI/accessibility observations and a candidate startup screenshot returned by the computer-use tool. It is not a mocked transport result. No browser console/network trace or saved screenshot artifact was collected.

## Observed results

- Candidate opened directly from `candidates/stage1/VOID-III.html`. The existing warning could be dismissed. Home, logo, search fields, tabs, bookmarks bar, settings button and metrics button rendered with the existing purple appearance.
- Candidate Browser Metrics opened and displayed Ready, endpoint `wss://wisp.mercurywork.shop/`, initialization **1,390 ms**, WASM initialization **17 ms**, relay handshake **521 ms**, and HTTPS health round trip **850 ms**. These are one observed startup sample, not a performance comparison or benchmark.
- Candidate loaded `https://example.com/` through its address bar. The proxied document contained the actual Example Domain text and Learn more link; the internal tab title and destination updated, and loading settled to Ready. This demonstrates actual outbound HTTPS through the initialized transport, beyond a WebSocket-open indication alone.
- Original opened directly from root `VOID-III.html` in another private host tab. Its startup warning, Home and Ready state rendered. The same example.com navigation produced the same visible document content and appropriate tab title/address.
- Original's Learn more link navigated through the proxy from `https://iana.org/help/example-domains` to `https://www.iana.org/help/example-domains`, showing Example Domains and its navigation/content links. This exercises a real link and redirect in the baseline. The corresponding candidate test was not reached.
- No regression was observed in these limited checks. There is insufficient evidence to rule out regressions elsewhere, so no speculative code changes were made.

## Still unverified in a real browser

- Candidate links, redirects and back/forward history.
- External site CSS, images and JavaScript execution, including dynamic fetch/XHR and interactive controls. Application-shell rendering is not proof of website-resource compatibility.
- Cookies, local/session storage, authenticated sessions and persistence across recovery.
- Multiple internal tabs and retained rendered state. Two host comparison tabs are not a test of VOID III's internal tab system.
- Actual Wisp disconnection, alternate-relay failover, network loss/recovery, bounded timeouts and cancellation under live conditions.
- Settings changes/persistence, bookmarks, theme controls, custom scrollbars and elastic scrolling with real mouse/trackpad input.
- Browser console errors, long-running memory use, streaming/media and website WebSockets.
- Separate Chromium, Safari, Windows and mobile validation; Opera GX was the only browser exercised.

The earlier **278/278 Node test** result remains controlled-test evidence, not a substitute for these checks. That suite was not rerun during this browser attempt.

## Safe manual completion checklist

Keep the candidate at its current path and leave the original untouched. Use a fresh private window; if other private windows already exist, use a separate temporary browser profile instead. Do not import your normal profile or sign in to personal accounts. Repeat each step on both files under the same network conditions and record differences.

1. **Open and connect.** Open `VOID-III.html` and `candidates/stage1/VOID-III.html` in separate host tabs. Dismiss the warning. Open Browser Metrics and record endpoint, runtime and initialization time. Load `https://example.com/` inside each application's address bar; require visible page content, not just Ready.
2. **Navigation and resources.** Click Learn more; verify the IANA page and final address. Use VOID III Back, Forward and Reload. Load `https://en.wikipedia.org/wiki/Cat`; check styled text and visible article images. Open `https://httpbin.org/`; require its JavaScript-generated API controls, expand GET `/get`, choose Try it out, then Execute, and inspect the actual response. If a service is unavailable or restricted, record that rather than counting it as a pass.
3. **Cookies and tabs.** Open `https://httpbin.org/cookies/set?void_stage1_probe=ok`, then `https://httpbin.org/cookies`; require `void_stage1_probe: ok` in the actual JSON response. Create a second internal VOID III tab, revisit the cookies URL, and check the cookie remains. Switch back to the first tab; verify its page/scroll state is retained. Close only the test tab. This checks a disposable cookie, not login compatibility.
4. **Failure and recovery.** In the host browser's Developer Tools, open Network and select Offline for the test tab. Request a new page inside VOID III and record the status/error and time until it settles. Restore No throttling, then retry; if needed use Settings → Advanced → Test connection. Require a fresh real page load with the existing tabs/cookie still intact. To verify actual relay failover separately, use DevTools request blocking for only the recorded Wisp endpoint, reload the candidate, and confirm a different endpoint plus successful HTTPS loading; remove the rule afterward. If the browser does not block that WebSocket, mark failover unverified rather than pretending it failed over. Do not change system-wide networking.
5. **UI and scrolling.** In Appearance, switch Void → Paper → Void, adjust and reset the scrolling sliders, and scroll a long settings section to both ends with mouse and trackpad. Test a bookmark, Quick Settings and internal tab switching. Reload the same file and check a deliberately changed preference remains. The existing touchpad warning remains a known limitation; compare behavior rather than assuming Stage 1 fixes it.
6. **Record and decide.** Capture any console error and exact reproduction steps, distinguish external-service refusal from an application failure, and repeat candidate-only failures in the original. Do not replace the release until candidate regressions are resolved and retested. Close the disposable private window/profile when finished; do not clear the regular profile's data.

## File integrity

The following SHA-256 values were checked before and after this attempt and were unchanged:

- Original: `749849fd30271ecd879cf4a51c10e506f9eca783404008eedf77161faccced35`
- Candidate: `cb94ee7c796f3de56bad4efe1a6d35248b328e16b82f3b10ca91da2dfa6cce81`

No release replacement or GitHub upload was performed.
