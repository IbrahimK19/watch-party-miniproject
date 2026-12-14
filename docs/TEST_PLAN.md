# Test Plan

This test plan covers the automated unit, integration, browser, network, and scale verification suites for the Decentralized P2P Watch Party Platform (`p2p-watch-party`).

## 1. Test Levels and Commands

Run all commands from `p2p-watch-party` unless otherwise noted.

| Level | Scope | Command |
|---|---|---|
| Static & Unit | ESLint, TypeScript `tsc`, build verification, 62 Node `node --test` unit/integration tests | `npm run check` |
| Production Smoke | Production asset packaging (`dist/`), HTTP headers, `/api/status`, authorized WebSocket smoke | `npm run smoke` |
| Benchmarks | Deterministic predictive vs naive sync simulation, WebSocket/SQLite adaptive compaction (local & 350 ms pong delay) | `npm run benchmark` |
| Default Browser | Binary 16 KiB block / 64 KiB piece SHA-256 transfer, fault injection, room lifecycle, invite isolation | `node tests/run_binary.cjs` |
| Progressive MP4 | Fast-start, trailing `moov`, silent MP4, seek to unbuffered range, HTTP 200/206/416, worker restart | `node tests/run_binary.cjs --progressive` |
| Media Cache | OPFS & IndexedDB piece persistence, eviction, readback, replacement isolation | `node tests/run_binary.cjs --media_cache` |
| Sync & Control | Authoritative play/pause/seek, rate-stretching (0.92x–1.08x), drift injection, SQLite event persistence | `node tests/run_binary.cjs --sync` |
| Startup | 10 consecutive guest join-to-canplay startup latency measurements | `node tests/run_binary.cjs --startup` |
| Network Degradation | Bandwidth limit below media bitrate, 4 s bulk blackout recovery, hash integrity | `node tests/run_binary.cjs --network` |
| Swarm & Seeding | Three-way comparison (host-only vs guest seeding), stale advertisement withdrawal | `node tests/run_binary.cjs --swarm` |
| Eight-Member | 1 host + 7 guests capacity, retry, decoding, and recovery | `node tests/run_binary.cjs --eight` |
| Large 5-Participant | 5-participant staggered-delay (`0, 25, 65, 125 ms`) progressive playback, seek, and guest seeding | `node tests/run_binary.cjs --large` |
| Scale (100–2048 MiB) | Single-host to guest transfer with OPFS backing, full piece-by-piece SHA-256 readback, heap/backing tracking | `$env:SCALE_MIB='100,500,1024,2048'; node tests/run_binary.cjs --scale` |
| Faults & UI | Injected SQLite trigger aborts (`--faults`), desktop/phone exhibition UI (`--exhibition`), 30-min soak (`--soak`) | `node tests/run_binary.cjs --faults` / `--exhibition` / `--soak` |

## 2. Failure-Mode Coverage (Section 22 Matrix)

| Scenario | Automated Coverage | Expected Behavior |
|---|---|---|
| 1. Guest joins before video selection | `browser_rooms.cjs`, `browser_startup.cjs` | Guest waits cleanly in room; playback attaches once host publishes manifest |
| 2. Multiple guests join simultaneously | `browser_eight.cjs`, `browser_large.cjs` | Room capacity (8) enforced; peers connect and receive manifest/chunks |
| 3. Host disconnects during transfer | `persistence.test.js`, `browser_rooms.cjs` | Host departure recorded; remaining guests retain verified chunks; no false recovery of missing pieces |
| 4. Seeding guest disconnects mid-request | `browser_swarm.cjs`, `scheduler_and_sync.test.js` | Inflight requests time out and reassign to remaining owners; stale advertisements withdrawn |
| 5. Peer sends corrupted data | `browser_binary.cjs`, `binary_transfer.test.js` | SHA-256 piece verification rejects corrupt data; piece is not stored/advertised; retried |
| 6. Duplicate chunk arrives | `browser_binary.cjs`, `chunk_store.test.js` | Idempotent ignore; ownership counted once |
| 7. Out-of-order chunks | `browser_binary.cjs`, `browser_progressive.cjs` | Stored by piece index; Service Worker serves ordered byte ranges |
| 8. Requested chunk unavailable | `browser_progressive.cjs`, `sw.js` | Bounded worker timeout returns HTTP 503 with `Retry-After: 1`; scheduler prioritizes urgent index |
| 9. Peer becomes unresponsive | `browser_large.cjs`, `chunk_scheduler.js` | Request deadline triggers retry and peer window backoff |
| 10. Guest refreshes during playback | `browser_faults.cjs`, `room-manager.js` | Resume token restores membership; verified cache reopens cleanly |
| 11. Browser storage quota exceeded | `chunk_store.test.js` | `QuotaExceededError` surfaces actionable error; never falls back to unbounded memory |
| 12. Browser autoplay blocked | `browser_exhibition.cjs`, `app.js` | Explicit "Enable playback" prompt shown instead of silent desync |
| 13. Host seeks to undownloaded section | `browser_progressive.cjs`, `browser_large.cjs` | Urgent range shifts to seek target; playback resumes after target pieces verify |
| 14. Sudden bandwidth drop | `browser_network.cjs` | Playback buffers/stalls gracefully below bitrate and resumes without corruption |
| 15. Concurrent control events | `persistence.test.js`, `room-manager.js` | Causal sequence/epoch validation converges deterministically |
| 16. Stale synchronization message | `clock_and_sync.test.js`, `sync_math.test.js` | Old epoch, mediaId, or sequence ignored |
| 17. Drift exceeds rate-stretch range | `sync_math.test.js`, `browser_sync.cjs` | Intentional hard-seek executed when drift > 1000 ms and buffer ready; counted in metrics |
| 18. DataChannel buffer growth | `binary_transfer.test.js`, `backpressure` | Byte-counted queue cap and `bufferedAmountLowThreshold` prevent memory exhaustion |
| 19. Signaling server temporarily unavailable | `live_rooms.test.js`, `signaling-client.js` | Existing WebRTC DataChannels continue; WebSocket reconnects with backoff |
| 20. SQLite transaction failure | `browser_faults.cjs`, `persistence.test.js` | Atomic rollback preserves prior valid state until retry |
| 21. Malformed signaling messages | `signaling_validation.test.js` | Rejected at trust boundary before state mutation |
| 22. Unsupported video codec / format | `player-stream.js`, `mp4_progressive.test.js` | Rejected with explicit format message; fragmented MP4 and missing `moov` rejected |
| 23. All remaining peers lack a chunk | `browser_swarm.cjs`, `app.js` | Accurately reports missing chunks unrecoverable without fabricating data |
| 24. TURN infrastructure unavailable | `network_policy.test.js` | Direct host/srflx candidates used when possible; relay status clearly distinguished |
| 25. Multiple peers request same urgent chunk | `browser_large.cjs`, `browser_eight.cjs` | Per-peer upload queues and aggregate pacing serve requests fairly |
| 26. Guest seeding interferes with own download | `app.js` (`UploadBudget`), `network_policy.test.js` | Aggregate pacing throttles/pauses seeding when local video is starved (`bufferedSeconds < 2`) |
| 27. Extended-duration session | `browser_soak.cjs` | 30-minute soak measures drift stability and memory bounds |
| 28. Tab closed without leaving | `chunk-store.js`, `file-worker.js`, `room-manager.js` | `navigator.locks` reaps abandoned OPFS/IDB caches; server times out presence |
| 29. Unauthorized playback control | `room_authority.test.js`, `browser_rooms.cjs` | Guest control attempts rejected by server/host epoch authority |
| 30. Join invalid or terminated room | `live_rooms.test.js`, `browser_rooms.cjs` | Explicit error returned; room isolation preserved |

## 3. Exit Criteria

- `npm run check` (lint, `tsc`, `build`, 62 unit tests) exits `0`.
- `npm run smoke` exits `0`.
- All Chrome browser suites (`default`, `progressive`, `media_cache`, `sync`, `startup`, `network`, `eight`, `swarm`, `exhibition`, `faults`, `large`, `scale` 100/500/1024/2048 MiB) exit `0` with `errors: []` and exact SHA-256 verification.
