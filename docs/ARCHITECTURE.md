# System architecture

The room service is the authority for membership, permissions and signaling. The host browser owns the active timeline and the original file. Each guest owns its verified pieces. All members must trust the invited host to supply the intended content. There is no media upload route.

```mermaid
flowchart TB
    subgraph Server["Control and persistence"]
        S["Node HTTP / WSS<br/>capabilities · roster · SDP · ICE · chat"]
        P["Matched protocol pings<br/>EWMA and hysteresis"]
        D["Progress coalescer<br/>250 / 1000 / 3000 ms"]
        DB[("SQLite WAL<br/>snapshots · events · metadata")]
        S -->|critical events| DB
        S --> P --> D -->|latest sequence| DB
    end
    subgraph Mesh["Browser media and synchronization"]
        H["Host file<br/>512 KiB reads · SHA-256"]
        G["Guest B<br/>piece scheduler and verifier"]
        C["Guest C<br/>piece scheduler and verifier"]
        H <-->|WebRTC blocks| G
        H <-->|WebRTC blocks| C
        G <-->|partial seeding| C
        H -.->|reliable commands and beacons| G
        H -.->|reliable commands and beacons| C
    end
    S <-->|control JSON| H
    S <-->|clock and progress| G
    S <-->|clock and progress| C
    subgraph Client["Inside each guest"]
        K["Verified memory / IndexedDB / OPFS"]
        R["Page-scoped service worker<br/>MP4 range responses"]
        V["HTML video"]
        A["Clock estimate and<br/>proportional controller"]
        T["Optional diagnostics and CSV"]
        K --> R --> V
        V -->|position and buffer| A -->|playbackRate| V
        A --> T
        K --> T
    end
    G --> K
    G --> A
    G --> T
```

The physical media path may include a TURN relay. The diagnostics classify the selected candidate pair, marking either endpoint's relay as relayed. A missing pair is unknown. The signaling service still uses bandwidth for control data. A mesh has n(n−1)/2 connections. Admission is capped at eight members. Plan a two-to-four-member demonstration.

## Runtime boundaries

| Concern | Source under p2p-watch-party | Ownership |
|---|---|---|
| Shell and interaction | public/index.html, night.css, js/room-view.js, js/room-invite.js | Room setup, local controls, participant list, diagnostics and sharing |
| Coordination | public/js/app.js | Composition, WebRTC negotiation, channel lifecycle, per-peer work and playback event routing |
| Signaling | public/js/signaling-client.js, server/signaling.js, server/transport.js | Message validation, session-bound routing and matched probes |
| Authority | server/room-manager.js | Capability verification, roster, current host epoch and transactional transitions |
| Data | public/js/binary-transfer.js, chunk-scheduler.js, network-policy.js | Piece integrity, deadlines, bulk flow control and aggregate pacing |
| Storage | public/js/chunk-store.js, file-worker.js | Memory map or session-specific private storage. Original host File is retained. |
| Playback | public/js/player-stream.js, byte-range.js, public/sw.js | Validation and page-bound range reads |
| Feedback | public/js/sync-controller.js, telemetry.js | Room clock, command validation, bounded feedback and history |
| Persistence | server/database.js, state-compaction.js | Versioned SQLite schema, triggers, latest-value buffering and journal |
| Verification | tests/, tools/, ../.github/workflows/checks.yml | Node, disposable Chromium profiles, browser instrumentation and build checks |

## Limits and reusable components

The browser application remains native JavaScript. The original code already includes real clock and transfer modules. Preserving their ES module interfaces keeps the same production algorithms under test. The large coordinator and partial type coverage remain maintenance costs. No account system, external deployment or public package publication is implied.

- Import `RoomClock` and `SyncController` from sync-controller.js. Pass monotonic epoch milliseconds to ping/pong. Reset on room, epoch or media changes. Only use accepted frames. Supply actual player readiness, available buffer and activation state to step. Positions use seconds.
- Import `prepareFile`, `frames`, `receiveFrame` and `BulkQueue` from binary-transfer.js. Provide a trusted manifest and a separate inflight map for each source. Only publish data after the receiver returns a verified buffer and storage accepts it.
- Import `ChunkScheduler` and `UploadBudget` to test scheduling and pacing without a video element. The calling application owns timers, connection identity, actual sends and retries. The mesh lifecycle is still tied to the application.
- Reproduction and limitations are in TEST_RESULTS.md, MEDIA_PIPELINE.md, SECURITY_REVIEW.md and KNOWN_LIMITATIONS.md. See adr/001-evolve-existing-stack.md for the tradeoffs.
