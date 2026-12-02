# Technical reference audit

Reference: the supplied `GUST.html` (the request called it `GUST(1).html`). File size: 3,793,840 bytes; 28,664 lines. The supplied reference remains untouched and is never served by VOID III. Its complete text was decoded, inventoried for script/style sections, function definitions, embedded payloads, URLs, dependencies, storage, and request mechanisms. The relevant request, renderer, runtime, cookie, and tab implementations were inspected directly. None of its frontend or custom proxy source was copied into the new application.

## Transport and fetching

- Lines 9297–10823 embed libcurl.js 0.7.4, a WASM build and JavaScript bindings. Its header credits ading2210 and LGPL v3. It carries networking, Wisp/WebSocket multiplexing, curl sessions, HTTP response headers, and abort handling.
- Lines 10824 onward contain the main application. It initializes libcurl and a Wisp endpoint; an optional pool probes and swaps public relays. This is browser-side HTTP/TLS over WebSocket tunneling, not a direct website iframe and not a service-worker proxy engine.
- `queueFetch` (14897), `runQueue` (15085), and `doFetch` (15140) implement priorities, concurrency, shared in-flight requests, memory/IndexedDB caches, request headers, cookies, and buffering.
- Redirects are followed manually, capped at 12. Cookies are captured at each hop. 307/308 preserve bodies; other redirect handling downgrades POST. Final URL is returned for rebasing.
- Request diagnostics, fingerprint/header normalization, relay benchmarks, user-agent preferences, ad interception, and extension rules are intertwined with essential transport. Those are not essential to the independent application.

## Documents, URLs, CSS, JavaScript, and resources

- `go` (18830) fetches the target, identifies the content type, parses HTML with DOMParser, installs a base URL, removes or transforms navigation and security metadata, and serializes a rewritten document into a blob iframe (20081 onward).
- Click/submit handlers pass navigation to the parent. The standalone router at 19396 handles relative/absolute anchors and URL-encoded GET/POST forms. FormData in the request shim is converted to URLSearchParams, so this is not general multipart/file-upload compatibility.
- CSS rewriting (16648 and 19469) resolves `url(...)`, replaces font/image resources with data/blob URLs, and recursively fetches imports with depth limits. The limited regex transformation does not establish universal CSS grammar support.
- Acorn 8.14.0 and acorn-walk 8.3.4 are embedded in the head under MIT notices. `rewriteLocationRefs` (19633) walks an AST and rewrites location references; it recognizes some shadowing and falls back to unmodified code on parse failure. This is not a complete JavaScript virtualization engine.
- Classic scripts are fetched and rewritten into data URLs while retaining external script elements. Module graph processing (19723 onward) scans import/export specifiers with regexes, maps real module URLs to data URLs through import maps, and rewrites import.meta.url. Graph size, fetch timeouts, and fallback-to-direct-loading remain limitations.
- The runtime (157xx–178xx) overrides fetch, XHR, WebSocket, EventSource, URL resolution, DOM attributes, dynamic scripts/styles/iframes, worker-related behavior, and resource URLs. Media is fetched to blobs or handled with range support. Some failed resources fall back to direct external URLs.
- Resource caches, caps, and blob revocation exist. These source paths demonstrate intended support; they do not establish compatibility with every website.

## Navigation, tabs, sessions, and storage

- The application keeps arrays of URLs and indices and bridges iframe location/history messages into its own browser history.
- Tab metadata includes title, URL, history, index, serialized page blob, scroll state, loading/abort state, and error state. Tabs are stored in namespaced localStorage. A single shared page frame is reused. Cached blobs and scroll restoration preserve some state, but switching documents recreates execution contexts and does not universally preserve live JavaScript state. A cap of eight warm tabs evicts older cached blobs.
- A domain/path-aware cookie jar in parent localStorage (12836 onward) supports expiration, host-only/domain cookies, secure cookies, and a document-cookie view excluding HttpOnly. Response Set-Cookie capture accounts for raw headers and redirects. It is a custom implementation, not the native browser cookie engine.
- Per-origin page localStorage is separately persisted and synchronized into blob pages. sessionStorage is an ephemeral in-memory shim, not a complete native session implementation. Some storage/browser APIs, including service-worker and cache-related interfaces, are partially emulated; source stubs must not be represented as real platform support.

## Dependencies and unrelated functionality

The reference embeds libcurl.js, Acorn, and acorn-walk. It can fetch Epoxy TLS 2.1.19-1, iso-639-1 2.1.11, Font Awesome 6.7.2 (and a 6.5.1 reference), Google Fonts for Space Grotesk / JetBrains Mono, and PDF.js 4.2.67. Wisp endpoints are external network services. Optional areas call Pollinations AI, Discord resources, the Chrome Web Store, Google favicon services, and GitHub APIs / Opera gaming assets. Bundled libcurl attribution names additional underlying C libraries.

The CSS/HTML and remaining application sections implement skins and emulated browser layouts, favorites/bookmarks, AI, tutorials, Elements inspection, custom spelling, extension installation and APIs, ad filters, favicon services, diagnostics, downloads/PDF display, gaming modifications, news, sound effects, user-agent customization, and many networking controls. They do not need to be ported to provide the requested browser proxy.

## Original hosted implementation decision

VOID III uses the reference to understand the transport–rewrite–render–session boundaries. It implements its own browser architecture and interface. The maintained Scramjet rewriter replaces the reference's bespoke blob/regex/AST runtime; Epoxy and a locally restricted Wisp relay supply transport. The runtime uses service-worker routing and persistent per-tab page contexts rather than a single shared blob iframe. HTML, CSS, JS, URLs, cookies, forms, and resources remain proxy engine concerns; UI and preferences are separate modules.

The original reference's LGPL/MIT code is not reused. The actual new packages are AGPL-licensed versions with their original notices retained, full source archives offered in Credits, and the original application licensed accordingly. Actual pinned package licenses, not assumptions from the reference or an upstream README, determine the new dependency notices.

## Standalone conversion

The later standalone conversion retains the existing shell and uses the reference’s embedded libcurl/Wisp, AST rewriting, data-resource and isolated document approach. It bundles the identical released libcurl.js, Acorn and acorn-walk versions with their licenses. Custom reference implementation code is not copied. See `standalone.md` for the conversion architecture, external relay pool and explicit compatibility differences.

The reference's primary relay defaults to `wss://wisp.mercurywork.shop/`, with `wss://mages.io/wisp/` as the named fallback. Its full optional pool also lists definitelyscience.com, lichology.com, motor-cycle-part.org, area.forwardersoft.com, truf.the-nest.at, thoughts.forwardersoft.com, wisp.terbiumon.top, anura.pro, nebulaproxy.io, invisiproxy.com, and english.algebra.teacher.vocabulary.homework.forwardersoft.com (each with `/wisp/`, except anura.pro and wisp.mercurywork.shop, which use `/`). Timing comments in the source are historical values, not current measurements. VOID III uses the five-endpoint subset documented in `standalone.md`; it does not call the other reference integrations.
