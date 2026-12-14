# Security and reliability review

13 December 2026. Reviewed the original b6b8ecd implementation and the revised local server. The checks below cover code review, isolated test databases, local WebSocket clients and fault injection. Production hosting, an external TURN provider, WAN behavior and independent penetration testing remain unverified.

## Trust and privacy

- Use a trusted single Node process behind TLS. Set `NODE_ENV=production` and `WATCH_ORIGIN=https://party.example.org` with the public HTTPS origin and no trailing slash. Missing or mismatched browser origins fail admission. Local development permits HTTP loopback origins matched to Host and originless Node test clients. Native clients can invent an Origin, so the server still checks capabilities and membership. Use a reverse proxy to restrict public request rates and limit room creation to intended users.
- The previous status endpoint revealed room names and host IDs. `GET /api/status` now returns aggregate counts, status and server time. The server still distinguishes an unknown room from a wrong capability. A custom room name may be guessable. Use a random identifier and treat the full invite as sensitive. Possession grants guest access for 15 minutes and members can share invites. A private room does not authenticate a person's real identity.
- Invites travel in URL fragments. Browser history, clipboard and screen sharing can disclose them. Session resume proofs rotate and expire after 15 seconds of disconnection. The server stores hashed verifiers. Chat text, display names and scalar room metadata persist in SQLite. Protect the database, WAL, backups and log directory with filesystem permissions and keep `WATCH_DB` outside the static root. Shut down before copying the SQLite files or use SQLite's backup mechanism. Deleting a row makes no promise of secure erasure.
- Signaling authenticates the WebRTC peer mapping. The owner of a room controls its media and timeline. An authorized host can supply undesirable files or misrepresent metadata. A guest can lie about piece availability or buffer progress. Accept bytes only after local cryptographic verification. Media integrity relies on the host manifest and the trusted signaling service. Invite only intended viewers. They can store and redistribute any received media and may learn network addresses. Seeding uses upload bandwidth.
- The page and worker have self-only scripts, no embedding, no referrer and MIME sniffing disabled. Inline styling is permitted. Chat and peer labels are escaped at rendering boundaries. WebSocket CSP permits ws/wss connections. Current origin policy is enforced on the signaling server. Do not rely on CSP alone for input validation.

## Server changes and residual risks

| Area | Revised behavior | Remaining limits |
| --- | --- | --- |
| Signaling and privacy | Origin validation, 64 KiB input limit, text schemas, 200 messages/s and 40 state operations/s per socket, 512 KiB outbound queue cutoff, 256 live sockets and 256 rooms per process | Limits are safety bounds. Load capacity is unmeasured. Public deployments need proxy quotas and disk monitoring. Slow clients may need to resume. |
| Lifecycle | Host-only END_ROOM atomically fences authority, erases live membership and resume capabilities and broadcasts ROOM_ENDED after commit. LEAVE_ROOM removes only the sender. Guests cannot assign roles or issue durable playback commands. | A failed final notification can leave disconnected clients unaware until their next attempted rejoin. Restart is fenced and never resurrects a historical media owner. |
| TURN | ICE configuration is returned on JOINED_ROOM. Both URL lists default empty. Configure comma-separated WATCH_STUN_URLS and WATCH_TURN_URLS. For TURN set a random WATCH_TURN_SECRET of at least 32 bytes shared only by Node and coturn. Each client gets a one-hour username and temporary HMAC credential per [coturn's REST convention](https://github.com/coturn/coturn/wiki/turnserver). | A room creator can obtain temporary credentials. Enforce relay quotas and access policy. Rejoin for fresh credentials before establishing new relayed connections after expiry. Relay traffic incurs bandwidth. No live TURN allocation was tested. |
| Data accounting | NTP_PONG reports per-connection messagesSent and bytesSent before that reply, excluding protocol framing. mediaBytes counts received binary application bytes minus rejected binary bytes. Every binary frame reaching the handler is rejected. | Counters reset on reconnect and exclude transport overhead, TURN and frames rejected earlier by the size limiter. They cannot detect data covertly encoded in allowed text fields. |
| Persistence | Migration 2 adds a snapshot consistency trigger, rolling history and diagnostic retention. Each generation retains 10,000 to 10,255 most recent events after reaching the threshold, checked every 256 inserts. Diagnostics retain at most 512 rows on new insert. Closed generations expire after 24 h. | Idempotency by sender and event ID covers retained history. Durable commands also use host epoch and sequence. Critical live controls over WebRTC and the server journal are separate operations. No distributed commit is guaranteed. |
| Concurrent diagnostic reports | Each accepted PEER_PROGRESS updates its author sequence and a room-wide buffer register in one SQLite transaction. Each independent reporter supplies one vector component. Keep concurrent maxima and resolve by server receipt order then author ID. NTP_PONG.roomBuffer reports the winner. Departure or replacement retires obsolete candidates. | A delayed old sample cannot dominate a newer report. The value is a self-report, never authority for playback or ownership. The volatile pending window can be lost on crash. |
| Adaptive compaction | Nonce-matched protocol ping/pong RTT uses 35% new sample weight, 10% hysteresis around 100 and 300 ms, 250/1000/3000 ms batching, and 1000 ms for missing or stale readings older than 45 s. NTP_PONG exposes rttMs and windowMs separately from the browser clock calculation. Only peer progress is compacted. | A pending window is anchored at first receipt. The 20 ms flush scheduler, event-loop delay, SQLite latency and network delay can extend actual delivery time. |

## Evidence

Run from `p2p-watch-party` using Node 26.12.0 on Windows. The original status regression failed because the response contained a private room name and host identifier. The first register and migration runs failed on an absent register and schema version 1. After corrections this command passed all 16 tests including live room admission, real WebSockets, termination rollback, concurrent connections, process restart, migration, SQL integrity, diagnostic rollback, stale pings, history trimming and queue rejection.

```sh
node --test tests/server_state.test.js tests/server_security.test.js tests/persistence.test.js tests/restart.test.js tests/live_rooms.test.js tests/signaling_rooms.test.js
node tests/state_benchmark.cjs
node tests/state_benchmark.cjs --degraded
```

Each benchmark mode sent 60 reports at nominal 50 ms spacing over two real loopback WebSockets with file-backed SQLite. The delayed mode used [ws manual pongs](https://github.com/websockets/ws/blob/master/doc/ws.md) with 350 ms delay on protocol replies only. Application delivery and WebRTC were unthrottled. Both receivers obtained sequence 60 in all modes. Counts include 8,773 input bytes and both recipients' output JSON. Setup, protocol frames, SQL register operations and disk syncs are excluded. Latency runs from the retained report's send time to receipt at the other client. Superseded reports have no latency sample.

| Pong delay ms | Coalescing | Measured RTT ms | Messages | Bytes | Diagnostic rows written | Median ms | P95 ms |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | Off | 4.457 | 180 | 28,857 | 60 | 3.089 | 6.422 |
| 0 | 250 ms | 2.806 | 90 | 13,797 | 15 | 78.822 | 242.135 |
| 350 | Off | 363.260 | 180 | 28,857 | 60 | 4.844 | 97.395 |
| 350 | 3000 ms | 364.349 | 64 | 9,445 | 2 | 54.371 | 2234.159 |

These are single runs. Only two samples reached the remote receiver in the last row. Lower traffic came at a measurable cost in diagnostic responsiveness. The run does not measure degraded media playback.

### Real browser regression

The first `node tests/run_binary.cjs` run timed out waiting for WELCOME while an in-progress client edit caused a syntax error in the cancellation handler. After correction, `node --check public/js/app.js` and `node tests/run_binary.cjs` exited 0. Two local headless Chrome 158.0.8127.108 processes transferred four random binary samples and verified all reconstructed SHA-256 digests. Delayed, duplicate, corrupt and stale traffic were injected in the 196,619-byte case. The final transfer followed a forced bulk-channel closure. The four-context room regression inspected authenticated membership, checked chat isolation, rejoined, promoted an eligible host before media selection, left one room, and confirmed termination of the other via the native confirmation dialog. Both affected clients returned to the entry screen without a stored resume credential. The public aggregate room count returned to zero.

```text
17 bytes 1 chunks SHA-256 match f0c1d736a556e404b410dc766368d6f79eb2e294de6d07fb08f3a0ce28e9bb80
65536 bytes 1 chunks SHA-256 match c2091b365d0b2b66d8d2b51cdab36c81cb84489d457d8cd5d692c922e6fef1ee
Faults { delayed: 1, duplicate: 1, corrupt: 1, stale: 1, sent: 8 } requests [ 0, 1, 2, 1, 3, 0 ]
196619 bytes 4 chunks SHA-256 match 808439c4ec997ffddb4ea538b1beb81dec26f6ad55bd944573e99320066b6e67
16777253 bytes 257 chunks SHA-256 match 5df4d3bf5dcb1ff8393417471ff54f0cc86fd93e64242e57ba9cc8fe3a4ee52c
Cleanup passed. Browser errors []
```

Here the test output uses “chunks” for 64 KiB verification pieces. Each piece travels in smaller transport blocks.
