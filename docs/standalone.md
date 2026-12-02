# VOID III standalone edition

Open `latest.html` directly in a current browser. No server, installation, extension, account, or frontend hosting is needed. The UI, scripts, styles, SVGs, Latin font files, networking WASM, parser, license notices, and downloadable application source are embedded. Internet access to a compatible public Wisp relay and the destination remains necessary.

## Architecture and reference audit

The complete supplied `GUST.html` was decoded and inventoried, including every embedded script. `tests/reference/source-inventory.json` records the script/function inventory; `docs/reference-analysis.md` describes the source mechanisms. The reference is 3,793,840 bytes and includes libcurl.js 0.7.4, Acorn 8.14.0 and acorn-walk 8.3.4. Its many unrelated interface integrations are excluded.

The standalone edition follows the reference's actual browser-side HTTP/TLS-over-Wisp and transformed-document architecture. It bundles the same three released library versions, including libcurl's WASM. Its adapter is independently implemented: the supplied custom application source has no explicit reusable license, so its frontend and bespoke implementation are not copied. The original modular VOID III interface is bundled without redesign. The hosted Scramjet/Epoxy implementation remains available for development and has not been replaced.

`standalone/transport.js` initializes libcurl, checks relay availability, queues up to 12 HTTP operations, buffers responses, captures raw Set-Cookie headers, follows up to 12 redirects, validates every destination, and exposes libcurl's WebSocket transport. `renderer.js` parses HTML, rebases attributes, embeds fetched CSS/images/fonts/media, rewrites scripts and module graphs, and recursively transforms embedded pages. `javascript.js` uses Acorn for location and module import rewriting. `page-runtime.js` bridges fetch, asynchronous XHR, WebSockets, forms, links, history, cookies, storage and dynamic resources back to the parent. `session.js` owns the cookie and per-origin storage maps. `proxy.js` adapts these modules to the existing browser's messages and maintains one live frame per tab.

Unlike a basic external iframe, the destination is fetched through the relay before rendering. Website code runs in an opaque sandbox without same-origin access to the application. An allowlisted message protocol checks both each frame's token and its Window reference. A restrictive document policy blocks unrewritten network resources; the runtime requests approved resources through the proxy. No browser security settings are changed. The reference sometimes falls back to direct network requests; this edition deliberately does not.

## Required networking infrastructure

The automatic relay pool consists of these endpoints present in the reference:

- `wss://wisp.mercurywork.shop/`
- `wss://anura.pro/`
- `wss://wisp.terbiumon.top/wisp/`
- `wss://mages.io/wisp/`
- `wss://motor-cycle-part.org/wisp/`

Initialization checks a connection and a real HTTPS response before selecting a relay. Availability is controlled by the external operators. No relay credentials are bundled. The selected endpoint and measured HTTP test duration are shown in Browser Metrics. A failed pool produces a visible error and retry/reopen path. A failed active relay handshake can trigger bounded failover after HTTP handlers drain; website status codes, challenges, certificate failures and rate limits never trigger relay rotation. There is no claim that local files evade filtering or that these services will remain reachable.

TLS runs in the bundled library. Relay operators can observe destination hosts, connection timing and plaintext HTTP traffic. Do not treat an arbitrary third-party relay as trusted infrastructure. The adapter rejects direct IP literals, local hostname suffixes, credentials in URLs, and non-web ports; DNS resolution and network-level destination enforcement remain the relay's responsibility. It cannot reproduce the hosted server's DNS pinning from a browser file.

## Persistence and migration

Preferences and bookmarks retain their existing `void-iii:` storage keys. Proxied site state uses separate `void-iii:standalone-cookies` and `void-iii:standalone-sites` keys. Site sessionStorage remains in memory per tab. Nothing clears or rewrites the old hosted proxy's storage.

A `file://` page cannot read localhost's storage. Use Settings → Privacy & Data → Export in the updated hosted app, then Import in the standalone file to transfer preferences, bookmarks and tab addresses. Imports validate the schema, normalize preferences and URLs, and ask before replacing data. Cookies, website storage, live page state and passwords are excluded. Select Restore previous tabs if you want saved addresses reopened on startup.

Chromium and Safari retained preferences and bookmarks across refresh in executed checks. Chromium also retained them when opening a second copy of the same file path. Moving/renaming the file, changing browser profiles, private browsing, or browser storage policies may change the storage bucket. If storage is unavailable, preferences and site data can remain in memory during the session; Privacy & Data explains the limitation and profile export remains available.

## Genuine compatibility boundaries

This is a document-rewriting proxy, not a full browser VM. It does not reproduce every capability of the hosted service-worker engine or every heuristic in the reference.

- Location rewriting handles common references; aliases, computed expressions, eval-generated code and complex scope patterns can evade it. Parse failures retain original source.
- Classic scripts, static module graphs, dynamic imports, common exact/prefix/scoped import maps and dynamic resources are supported. Module graphs are bounded at 250 modules. Import-map mutation after resolution and credentialed cross-origin module graphs are incomplete; workers, service workers and IndexedDB are not virtualized.
- Fetch/XHR responses are buffered, not streamed to the page. Synchronous XHR, EventSource streaming, streaming media/range playback, DRM, WebRTC, native downloads, OAuth/passkeys and browser-origin-dependent authentication are not guaranteed.
- Navigation has a 45-second deadline while the browser event loop is responsive. Each response is capped at 64 MB; nested pages are capped at five levels. Resource memoization holds up to 400 entries per document. Responsive srcset currently uses the first candidate. Complex CSS import grammars and CSSOM-driven URL changes may need additional handling.
- Cookies support domain/path, Secure, HttpOnly and expiry, but do not fully model SameSite, partitioning or the public suffix list. Native browser cookies are never exposed. Custom local/session storage does not reproduce all native storage events or quotas.
- CORS response checks are applied to page fetch/XHR, but this is not a complete native preflight implementation. Do not rely on it as a secure multi-user hosting service.
- WebSocket transport is bridged with per-document limits and closes when tabs close. Negotiated extension/protocol details and close-code fidelity are limited by the library.
- Navigation preserves same-document state and independent live tabs. Back/forward across full documents reloads them. Closing/reopening a tab or restarting the HTML restores addresses, not live JS state.
- Search providers can return challenges, rate limits or proxy blocks. A rendered challenge is not a successful search result. Google retains its warning. HTML rejection and verification responses can now render inside the sandbox with their actual HTTP status; no challenge-solving or rate-limit evasion is implemented.
- Metrics show real transport counters, stored entries and browser APIs. Total page load includes fetch/rewrite time; paint/resource timing entries describe the sandboxed document. Unavailable APIs show N/A.

The October 18 [JavaScript compatibility update](javascript-compatibility.md) documents inert `noscript` handling, preserved loader metadata, script ordering, strict module response validation, bounded transformation reuse and sanitized script diagnostics. Microsoft scripts now pass the initial no-JavaScript fallback but request a real top-level browsing context; complete sign-in remains unsupported. The update preserves the sandbox rather than spoofing browser capabilities.

## Privacy and host-tab appearance

Settings → Privacy & Data includes an independent about:blank launch, an explicitly enabled Panic Key with four actions, and host-tab title/favicon customization. The blank instance keeps its own tab list in memory and does not overwrite the original saved tabs. Browser popup, close and about:blank reload restrictions still apply. Widgets has been removed, the footer is unified, and Control spacing is the tenth appearance slider. The current compatibility, performance and icon-license findings are in `docs/compatibility-update.md`. See `docs/privacy-testing.md` for implementation details and executed results.

## Build and licenses

Developers can run `npm ci` then `npm run build:standalone`. End users only need the generated HTML. Source remains modular under `public/` and `standalone/`; the build substitutes the standalone adapter, bundles modules, embeds assets and emits `VOID-III.html`.

Credits includes downloadable notices and the embedded source archive. The archive includes the exact libcurl.js revision `a641cdd857356db6b8ed46c5341cc8f85c4190ba` and Wisp client revision `455b9186bfbd0915ed7082c9d356af2157ab014f`, upstream build scripts, application source and lockfile. The upstream scripts identify and fetch the C dependency releases; rebuilding WASM requires their documented Linux/Emscripten toolchain. The bundled npm library is unmodified and can be replaced by a compatible modified build. Font notices and component copyright notices are retained. SF Pro is selected from installed system fonts and is not redistributed.

Executed results are recorded in `test-results/standalone-results.json`, `standalone-extra.json` and `reference-comparison.json`. See `docs/standalone-testing.md` for the final test record.
