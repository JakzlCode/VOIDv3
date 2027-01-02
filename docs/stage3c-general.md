# Stage 3C compatibility

Virtual History methods now also handle prototype calls. Relative anchors track same-document route changes when there is no explicit base. Blob WebSocket frames retain send order and typed views retain their original byte ranges.

Page fetch can receive incremental GET responses for text/plain, text/event-stream, application/octet-stream, application/x-ndjson and application/json-seq through the existing bounded media bridge. EventSource runs inside the isolated page and consumes the same filtered fetch responses. Each message is limited to 1 Mi characters. A completed stream can reconnect using the last event ID. Initial connection failures and invalid MIME types are terminal. Existing transport timeouts and payload limits still apply.

These changes do not add a direct network fallback, service workers, DRM support or a Bare WebSocket implementation. Local controlled tests cannot certify live service compatibility.
