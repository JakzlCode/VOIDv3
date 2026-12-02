# Scrolling and error handling

## Native and opt-in mouse scrolling

Touchpad mode is the default. The browser handles wheel input, touch panning, momentum, reversal and boundary effects. VOID III observes native offsets and draws a stationary side rail during ordinary scrolling. DOM offsets and the visual viewport do not provide a portable compositor rubber-band displacement. If a browser exposes native boundary travel through its raw scroll offsets, only the thumb extends by that measured displacement. The fixed or top-layer SVG stays at the native boundary when movement is unavailable. It receives no independent spring.

Mouse mode explicitly opts into the earlier bounded resistance mapping and critically damped spring. One controller displaces the content. Its sampled offset extends only the thumb beyond the anchored track. It cancels only boundary or stretched-return input, and leaves ordinary interior scrolling native. Switching off, returning to Touchpad, hiding the document or destroying the area clears translations and removes mouse listeners. Mouse mode is unsuitable for trackpads and shows an acknowledgment modal on user selection. Restoring saved preferences never opens that modal.

Elasticity defaults to 130% over 0–200%. Bounce-Back Strength defaults to 45% over 5–200%. These controls are visible only in enabled Mouse mode. Reduce Motion and zero animation speed disable the custom spring and decorative transitions. They do not control the browser’s native physics.

Settings panels and menus contain scroll chaining. Opting into website scrollbar styling leaves the website’s native panning rules intact. The root or nested scroller remains the source of native position and history restoration. [CSS Overscroll Behavior](https://drafts.csswg.org/css-overscroll/)

The curved track geometry is adapted from [cbolson’s MIT-licensed CodePen](https://codepen.io/cbolson/pen/vELrOPz). The notice and the Chromium mouse mapping’s BSD notice remain in source and the standalone package.

## Error accuracy

Transport failures retain their libcurl code and original message alongside the friendly message. The UI classifies real HTTP responses separately from DNS, TLS, timeout, connection and relay errors. Generic fetch failures do not become CORS diagnoses. Unknown failures remain unknown. Technical details omit URL credentials, query values, fragments and recognizable secret headers/fields.

Only address-related failures and HTTP 404 receive spelling/path suggestions. Retry uses the unchanged requested address; Edit Address selects the existing address field. HTTP error documents remain rendered in their original sandbox and can be revealed with **View website response**, preserving legitimate sign-in and verification flows. The application never inserts tooltips or scrolling code into website error documents.

The controller enhances application-owned error pages, error tabs, the status indicator and proxy diagnostics. Keyboard focus and touch activation expose the same compact explanation as hovering. Failed initialization can restart the standalone file with the pending address kept temporarily in session storage; storage denial is reported instead of discarding it silently.

## Integration test fixtures

The public httpbin `/base64/` endpoint currently returns `text/plain` with `nosniff`. The proxy correctly shows those responses as text. `installHtmlFixtures` changes the declared MIME type only inside the browser test harness, for three exact fixture prefixes owned by these tests. The document bytes and its resources still travel through the real relay. Production code and third-party website response headers are unchanged. These are controlled renderer integration tests, not evidence of universal dynamic-site compatibility. HTTP status, TLS rejection and ordinary external-page tests use unmodified responses.


Website scrolling
-----------------
Appearance → Scrolling distinguishes Interface Scrollbars (default on) from Website Scrollbars (default off). Stable setting IDs and Quick Access remain. Settings version 5 preserves explicit opt-ins and opt-outs. An older true value without a customization marker is indistinguishable from the former default, so it safely migrates to off and shows a notice until the user chooses. Themes, bookmarks, shortcuts, appearance sliders, and other settings are retained.

Disabled website scrolling does not inject the scrolling implementation, stylesheet, overlays, or physics. The existing authenticated bridge can lazily install the bundled implementation after opt-in, without reloading the page, and destroys the controller on disable. The development engine likewise installs only on request. The original page scrollbars remain until an enabled replacement successfully renders. Existing hidden/custom scrollbar declarations and direct accessible custom scrollbar controls are skipped. Scoped drawing rules target owned overlays, and no layout padding is added to websites.

Native editors, shadow-root scrollers and unrewritten cross-origin frames retain browser scrolling. CSP or unsupported APIs may prevent opt-in installation; the bridge fails back to original scrolling. No browser security protections are disabled to install the feature.

