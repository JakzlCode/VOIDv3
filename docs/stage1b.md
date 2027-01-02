# Stage 1B development notes

Wisp Only is the default. In Advanced, choose Hybrid to enable simultaneous Wisp and Bare v3. Save one or two authorized Bare server roots. With no root, Hybrid runs on Wisp alone. Bare Only requires a root and cannot use website WebSockets. Operators of Bare servers can read destination HTTPS data, including cookies and passwords. Use a separate browser profile for testing. The mode, endpoints and concurrency settings follow settings synchronization. Manual connection mode selects the Wisp relay and honors the existing fallback preference. Bare Only hides Wisp management.

One scheduler owns all request slots. Independent work is scored by current load, smoothed header latency, body transfer speed, failure streak and an origin preference. The browser may impose a lower physical connection limit. Session-dependent requests stay on a selected member. Preflight, redirects and body reads keep the reservation. No client races or cross-transport replay. A transport switch stops active work. Retry interrupted pages explicitly. Provider cooldowns can temporarily block new pool requests. Endpoint statistics are in memory only.

This is an independent implementation informed by GUST (Nautilus OS, commit 8aeba8d). No GUST source or settings are bundled. The dedicated server manager is outside this development stage.
