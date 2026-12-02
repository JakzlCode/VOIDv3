# Stage 5 follow-up — address controls and appearance instances

November 6, 2026. Updated candidate: `candidates/stage5/VOID-III.html`.

## Implemented

- Corrected the toolbar's grid/flex mismatch: the address form now grows to fill the available desktop width. The text field can shrink naturally instead of forcing the form into a content-sized column. Narrow viewports use a deliberate second row for the full-width address bar, with the existing measured toolbar height keeping the sidebar aligned.
- Moved the heart, Fullscreen Tab and Quick Settings into one group inside the address bar. A separate edge toggle collapses/expands it using the existing motion timing. Hidden controls become inert immediately, keyboard focus moves safely to the toggle when needed, and the preference persists. Address field height and native editing/submission behavior remain intact.
- The heart adds/removes the current URL through the existing Bookmarks store. It uses the existing validation, deduplication, persistence and change events; internal pages are disabled. The filled state, accessible label and tooltip follow the current URL.
- Removed the audio popover's explanatory paragraph. Mute, percentage, native 0–200% range with exact 1% steps, per-tab state and the actual boost-limit status remain.
- Fixed Quick Settings positioning so a left-edge anchor cannot place its popup outside the viewport.
- Added **Sync Appearance to All Tabs** under Appearance, also discoverable through settings search and eligible for Quick Access. It is a one-shot action targeting separate VOID III browser instances, not website tabs inside one instance.

## Appearance isolation and persistence

Open instances retain their own in-memory state. A separate sessionStorage snapshot retains each instance's appearance across reloads, overriding the shared last-used defaults only for visual fields. Shared settings are not watched for continuous appearance changes. Last-used global settings continue to seed new instances, preserving the existing preferences format and migration behavior.

The explicit BroadcastChannel action sends only allowlisted appearance, visual layout and tab-cloaking fields. It does not send relay settings, search choices, shortcuts, Panic Key data, bookmarks, cookies, credentials, website storage or navigation state. Receiving instances use the existing settings update/subscription path, so theme previews, controls, CSS tokens and injected scrollbar preferences update without page reloads. Network configuration and website state remain their own.

Requests use unique IDs, bounded sender tracking, acknowledgments and timestamps/sequences. Old, repeated or out-of-order messages are rejected, including messages older than a newer local edit. Receivers do not echo appearance changes. The sender reports the number of instances that actually acknowledge applying the configuration. Channel/listener/timer cleanup occurs on disposal.

Profile import deliberately updates the current instance snapshot before reloading, avoiding an old session snapshot masking imported appearance. Motion's remembered nonzero speed and scrollbar configuration flags survive full appearance synchronization; ordinary control edits retain their existing behavior.

## Preservation

Baseline: **491 tests passed, 0 failed, 0 skipped**; the Stage 5 artifact verifier passed before edits. The previous Stage 5 HTML is retained at `backups/stage5-followup-baseline/VOID-III.html`, with source backup `project.tar.gz` in the same directory. Protected SHA-256 values are in `SHA256.txt`.

The original release and Stage 1–4 candidates remain byte-identical. The entire standalone proxy, Wisp management, transport, renderer/runtime, security policies, audio engine and fullscreen controller remain unchanged by this follow-up. No dependencies were added. Only the requested Stage 5 candidate is rebuilt. No GitHub push or promotion occurred.

## Verification

- Full suite: **507 passed, 0 failed, 0 skipped**; **16 new regression tests**. Prior tests are preserved.
- Actual settings modules run in separate VM documents with shared local storage and independent session storage. Controlled BroadcastChannel adapters verify two/three-instance isolation, one-shot propagation, subsequent independent edits, reload behavior, profile import, unavailable communication/storage, stale messages, send failure and pending-action cleanup.
- Actual bookmark storage and toolbar controller tests verify toggling, duplicates, disabled internal URLs, focus/inert/ARIA behavior and saved expansion state.
- Structural checks verify the three controls live inside the form as non-submit buttons, responsive growth rules, motion tokens, heart asset and the compact audio popover. A positioning test checks Quick Settings against a narrow viewport and left-edge anchor.
- Existing networking, history, security, audio, fullscreen and finite stress tests run in the full suite.
- The follow-up artifact verifier validates the embedded module and pinned WASM, updated embedded source/assets, required controls and protected checksums. Results and source hashes are in `test-results/stage5-followup/verification.json`.

These are Node/VM/DOM/API-adapter tests, not real-browser measurements. Browser access remains restricted; no workaround was attempted.

## Browser limitations and acceptance

BroadcastChannel and sessionStorage behavior for `file://` and inherited `about:blank` origins varies. The application catches unavailable storage/channels. If no peers acknowledge, it reports that no other instances replied and the browser may isolate local files; it does not claim synchronization succeeded. Without usable sessionStorage, appearance remains independent during the current open session, but per-instance reload restoration cannot be guaranteed. Separate origins/browser profiles do not communicate. Suspended tabs may miss the short acknowledgment window or reject expired messages.

Manual acceptance: open the updated file in two separate browser tabs; change A's theme/accent and check B stays unchanged; sync A and check B updates once; change B and check A stays unchanged; reload each and verify its own appearance. Check collapsed/expanded toolbar persistence, long/pasted URL editing, heart add/remove and bookmark-manager synchronization, narrow-window Quick Settings, fullscreen entry/exit and the 1%-step audio slider. Existing autoplay, boost and fullscreen permission limits from Stage 5 still apply.

The updated candidate is ready for this manual acceptance; it has not been promoted.
