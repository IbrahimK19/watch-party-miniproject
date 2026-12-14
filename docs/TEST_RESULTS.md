# Verification record · 14 December 2026

Windows, Node 26.12.0, Chrome 158.0.8127.108 and independent local browser profiles. The evidence folder contains captured logs and raw samples. This document supersedes historical README benchmarks. The loopback tests do not establish WAN, physical-device, TURN, CI or container behavior.

| Gate | Result | Evidence |
|---|---|---|
| Fresh install and production build | 62 tests passed, lint, selected strict type checks and syntax checks passed. Schema 2 integrity passed. Production smoke and npm audit passed. | [Clean install](evidence/clean-install.log) |
| Rooms and binary transport | Isolated rooms, reconnect, chat, end, corruption, duplicates, stale responses and channel replacement. Exact comparison from 17 to 16,777,253 bytes. | [Default](evidence/default-final.log) |
| Transactions | Injected real SQLite aborts on replacement and departure. Prior state held until retry. Guest refresh, activation and local EOF recovery passed. | [Faults](evidence/faults-final.log) |
| Progressive MP4 | Presentation advanced 6 to 29 frames at 32 of 178 pieces. Seek to 36 s requested piece 132. Full and partial HTTP reads, cancellation, replacement, worker restart, silent and tail-index MP4 passed. | [Progressive](evidence/progressive-final.log) |
| Startup | All ten guest join-to-canplay measurements below five seconds for the small fixture. | [Startup](evidence/startup-final.log) |
| Room size and UI | Seven guests with a host, retry and decoding. Separate desktop and phone-size browser tests covered joining, drag and drop, controls, diagnostics and hostless play. | [Eight](evidence/eight-final.log), [UI](evidence/exhibition.log) |
| Partial seeding | Paused three-way comparison. Host-only payload 23,215,462 B. Swarm host 16,006,502 B, guests 7,208,960 B. Guest supplied piece 23 while owning 27/178. Verified overlap, full reconstruction and stale advertisement withdrawal. | [Trace](evidence/swarm-latest.json), [swarm](evidence/swarm-final.log) |
| Clock and correction | Healthy 30-minute run before final UI changes, 1,737 pairs, absolute median 33.638 ms and p95 59.074 ms. Short injected +450, −450 and +1500 ms tests required 0, 0 and 1 corrective seeks. | [Soak](evidence/soak.csv), [sync](evidence/sync.json) |
| Weak connection | Limited link below media bitrate stalled. Playback recovered after a four-second injected bulk blackout. Both reconstructed hashes matched. | [Network](evidence/network-final.log) |
| Diagnostics | Two real WebSockets, 60 inputs. Local totals 180 to 86 messages, 28,857 to 13,131 B. Injected 350 ms pong delay gave 180 to 64 messages and 28,857 to 9,445 B. Higher delivery latency. Controller baseline is a separate deterministic simulation. | [Benchmarks](evidence/benchmarks.log) |
| Disk cache | Verified IndexedDB ranges and OPFS writes. 100 and 500 MiB readbacks matched. 1 GiB matched in full but browser logged HTTP 503. **Failed overall**. 2 GiB stopped at 1,441,792 B with an HTTP 503 and storage error before playback. **Failed**. | [Cache](evidence/cache-after.log), [scale](evidence/scale-summary.log) |

## Repeat locally

Use p2p-watch-party as the working directory. The local npm installation must be present. Run `npm.cmd run check`, `npm.cmd run smoke` and `npm.cmd run benchmark`. The harness starts and cleans up its own server and profiles. Use a disk with at least 10 GiB free. Set FFMPEG_PATH to the installed FFmpeg executable when absent from PATH. CHROME_PATH overrides the Windows Chrome default.

```powershell
$env:TEMP=(New-Item -ItemType Directory -Force ./test-output/tmp).FullName
$env:TMP=$env:TEMP
node tests/mp4_fixtures.cjs --large --soak
# Set the value below to the Fixture directory printed by that command.
$env:MP4_FIXTURES='E:\replace-with-printed-fixture-directory'
node tests/run_binary.cjs
foreach ($suite in 'media_cache','progressive','sync','startup','network','eight','swarm','exhibition','faults','large','soak') {
    node tests/run_binary.cjs "--$suite"
    if ($LASTEXITCODE -ne 0) { throw "Failed $suite" }
}
# Generate once in a fresh fixture directory. Run transfers separately.
Remove-Item Env:SCALE_MIB -ErrorAction SilentlyContinue
node tests/scale_fixtures.cjs
foreach ($size in '100','500','1024','2048') {
    $env:SCALE_MIB=$size
    node tests/run_binary.cjs --scale
    if ($LASTEXITCODE -ne 0) { throw "Failed $size MiB" }
}
```

Scale throughput starts at host readiness and excludes independent digest readback. First play is timed from file selection. Peak heap and backing-storage counters are samples from the browser debugger. They exclude total process memory and disk usage. Raw data covers individual runs, with no population-level performance claim.
