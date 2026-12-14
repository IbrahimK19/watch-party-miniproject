# Requirements traceability

The seven S rows map the synopsis. A rows expand the engineering brief. Paths are relative to p2p-watch-party. Test names in this table are planned checks until execution is recorded in TEST_RESULTS.md.

| ID | Acceptance | Implementation | Evidence to collect |
|---|---|---|---|
| S1 mesh | Three isolated clients, guest reseeds a verified piece, two sources, no media server | public/js/app.js, chunk-scheduler.js | browser_swarm, binary, large |
| S2 slicing | 16 KiB transfer blocks, correct tail, exact SHA-256, frames before completion | binary-transfer.js, player-stream.js, sw.js | binary_transfer, browser_progressive |
| S3 predictive sync | 0.92–1.08, ≤250 ms healthy p95, no minor corrective seek | sync-controller.js | sync_math, browser_sync, browser_soak |
| S4 RTT | Real matching protocol pongs, separate application and ICE stats | server/signaling.js, peer-manager.js | persistence, state_benchmark, browser tests |
| S5 compaction | 250–3000 ms, final sequence survives, fewer bytes, commands immediate | server/state-compaction.js | persistence, state_benchmark |
| S6 SQLite | Atomic journal, recovery, triggers, causal merge, deterministic concurrent winner | server/database.js, room-manager.js | persistence, restart |
| S7 signaling | SDP/ICE, room isolation and no application media forwarding | server/index.js, signaling.js | live_rooms, browser_rooms, browser_swarm |
| A1 lifecycle | Create, join, resume, leave, end, chat, sole host | room-manager.js, signaling-client.js | live_rooms, browser_rooms |
| A2 large media | Bounded memory, persistent cache, seek and quota handling | chunk-store.js, player-stream.js | browser_large, storage tests |
| A3 weak links | Bound queues, adjust requests and uploads, recover lost work | chunk-scheduler.js, binary-transfer.js | browser_binary, browser_swarm, degraded network suite |
| A4 experience | Responsive setup, player, keyboard, drag/drop, diagnostics | public/index.html, app.js | browser screenshots, browser_rooms |
| A5 release | Reproducible install, CI, health, secure origin and external service config | package-lock.json, server, deployment files | clean build, audit, production smoke |
