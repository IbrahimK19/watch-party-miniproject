# Benchmark Results

All results below are from actual executions on Windows (`Node v24.21.0` / `v26.12.0`, `Chrome 158.0.8127.108`). Simulated inputs are explicitly labeled; loopback runs do not represent WAN or managed TURN throughput.

## 1. Predictive Rate-Stretching vs Naive Hard-Seek (Deterministic Simulation)

Source: `npm run benchmark` (`tests/run_all_benchmarks.js`), `docs/evidence/benchmarks.log`.

| Controller | Source | Samples | Hard Seeks | Rate Adjustments | Mean Abs Drift (ms) | Median Abs Drift (ms) | P95 Abs Drift (ms) | Max Drift (ms) |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Naive seek (>50 ms) | Deterministic simulation | 1,200 | 9 | 0 | 19.83 | 16.44 | 42.49 | 1,511.32 |
| Predictive (0.92x–1.08x) | Deterministic simulation | 1,200 | 1 | 224 | 38.25 | 22.00 | 140.50 | 1,508.99 |

**Takeaway:** The predictive controller eliminated 8 of 9 disruptive hard seeks under jitter while keeping rate adjustments bounded within `[0.92, 1.08]`, at the expected cost of slightly higher transient drift during smooth rate convergence.

## 2. Live 30-Minute Browser Soak (Measured Loopback)

Source: `docs/evidence/soak.csv` (recorded on Chrome 158, 1,737 sample pairs).

- **Median absolute drift:** `33.638 ms`
- **P95 absolute drift:** `59.074 ms`
- **Short injected drift tests (`docs/evidence/sync.json`):** `+450 ms` (0 seeks), `-450 ms` (0 seeks), `+1500 ms` (1 corrective seek).

## 3. Adaptive Delta Compaction (Live WebSocket + SQLite)

Source: `npm run benchmark` (`tests/state_benchmark.cjs` and `--degraded`), 60 progress inputs over 2 real WebSockets with SQLite persistence.

| Scenario | Compaction Enabled | Pong Delay (ms) | Window (ms) | Measured RTT (ms) | Total Messages | Total Bytes | SQLite Writes | P50 Latency (ms) | P95 Latency (ms) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Local healthy | No | 0 | 250 | 17.29 | 180 | 28,857 | 60 | 91.86 | 252.22 |
| Local healthy | Yes | 0 | 250 | 2.60 | 86 | 13,131 | 13 | 107.69 | 430.11 |
| Degraded link | No | 350 | 3,000 | 363.42 | 180 | 28,857 | 60 | 81.28 | 207.06 |
| Degraded link | Yes | 350 | 3,000 | 351.47 | 64 | 9,445 | 2 | 162.58 | 2,456.05 |

**Takeaway:** Adaptive compaction reduced control-plane bytes by **54.5%** locally (`28,857 B -> 13,131 B`) and **67.3%** under 350 ms degradation (`28,857 B -> 9,445 B`), and reduced SQLite writes from `60` to `13` (healthy) and `2` (degraded), trading higher delivery latency for coalescible telemetry while keeping critical playback commands immediate.

## 4. Three-Peer Partial Seeding Comparison (Measured Loopback)

Source: `docs/evidence/swarm-latest.json` (`node tests/run_binary.cjs --swarm`).

- **Host-only (guest advertisements blocked):** `23,215,462` host payload bytes.
- **Swarm enabled (guest seeding active):** `16,006,502` host payload bytes (**31.1%** reduction in host upload), `7,208,960` guest-seeded payload bytes.

## 5. Large-File OPFS Scale Transfers (Measured Loopback, Chrome 158)

- **100 MiB** (`docs/evidence/scale-summary.log`): `preparedMs: 1,403`, `firstMs: 5,636` (45/1,600 pieces), `elapsedMs: 44,993` (`2.22 MiB/s`), `stalls: 0`, `frames: 1,018`, peak guest heap `3.27 MB`, retained payload `0 B`, SHA-256 verified.
- **500 MiB** (`docs/evidence/scale-summary.log`): `preparedMs: 6,686`, `firstMs: 19,279` (50/8,000 pieces), `elapsedMs: 260,241` (`1.92 MiB/s`), `stalls: 1`, `frames: 5,982`, peak guest heap `9.45 MB`, retained payload `0 B`, SHA-256 verified.
- **1024 MiB (1 GiB)** (latest verified rerun): `preparedMs: 6,770`, `firstMs: 8,612` (49/16,384 pieces), `elapsedMs: 226,480` (`4.52 MiB/s`), `stalls: 0`, `frames: 5,413`, peak guest heap `17.26 MB`, retained payload `0 B`, `errors: []`, SHA-256 `73729244272903f61262f44258d371b45725826567aeee864777ed4f5962caf9` verified.
- **2048 MiB (2 GiB)** (latest verified rerun): `preparedMs: 21,995`, `firstMs: 26,821` (82/32,768 pieces), `elapsedMs: 463,919` (`4.41 MiB/s`), `stalls: 0`, `frames: 10,993`, peak guest heap `33.02 MB`, retained payload `0 B`, `errors: []`, SHA-256 `2776e8edbea0815a395688fc48aac47cb227afb206f92e5c05d5fb8265e3686b` verified.

## 6. Five-Participant Staggered-Delay Large MP4 (`--large`, 3,315 chunks)

- **Early playback start:** `1.011 s – 2.017 s` (with `17 – 26` of `3,315` pieces).
- **Seek to 90 s recovery:** All 4 guests resumed within `5.033 s – 9.071 s`.
- **Completion:** All 4 guests completed all `3,315` pieces in `123.739 s – 128.788 s`.
- **Guest seeding counts:** `[1657, 1425, 1155, 1313]` chunks seeded by guests.
