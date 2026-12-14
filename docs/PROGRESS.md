# Continuation checkpoint · 14 December 2026

**Current request** Make this project runnable and resumable in Antigravity or any other model before the current coding session ends. Open the root directory. Follow [START_HERE.md](../START_HERE.md) for the launcher, quick demo and continuation prompt. The assignment is embedded in [ENGINEERING_BRIEF.md](ENGINEERING_BRIEF.md). No Codex attachment or conversation is needed.

## Verified snapshot

The base application commit is `802deab` on `engineering/verified-watch-party` (with local continuation fixes and M21–22 documentation added on top). Main is preserved at `b6b8ecd`. No push, deployment or public tunnel.

M0–22 are implemented and locally verified on Windows (`Node v24.21.0`, `Chrome 158.0.8127.108`), with external WAN / managed TURN infrastructure remaining unverified due to no hosted TURN server in the local environment. See [current test results](TEST_RESULTS.md) for exact tests and [known limitations](KNOWN_LIMITATIONS.md).

## Latest continuation milestone results (2026-12-14)

1. **2 GiB (`--scale`, `SCALE_MIB='2048'`)**: Passed on Chrome 158 with OPFS (`2,147,483,648 B`, `preparedMs: 21,995`, `firstMs: 26,821` at 82/32,768 pieces, `elapsedMs: 463,919`, `4.41 MiB/s`, `0` stalls, `10,993` frames, `errors: []`, full SHA-256 readback `2776e8edbea0815a395688fc48aac47cb227afb206f92e5c05d5fb8265e3686b`). Added diagnostic `error.cause` logging to `stopDownload` in `public/js/app.js`.
2. **1 GiB (`--scale`, `SCALE_MIB='1024'`)**: Passed on Chrome 158 with OPFS (`1,073,741,824 B`, `preparedMs: 6,770`, `firstMs: 8,612` at 49/16,384 pieces, `elapsedMs: 226,480`, `4.52 MiB/s`, `0` stalls, `5,413` frames, `errors: []`, full SHA-256 readback `73729244272903f61262f44258d371b45725826567aeee864777ed4f5962caf9`). Fixed `cursor` TDZ in `public/sw.js` catch block and added redacted stream read-failure logging.
3. **Additional browser & benchmark suites**:
   - `node tests/run_binary.cjs` (Chrome 158): Passed (`errors: []`).
   - `node tests/run_binary.cjs --progressive` (Chrome 158): Passed (`No unexpected browser errors`).
   - `node tests/run_binary.cjs --media_cache` (Chrome 158): Passed.
   - `node tests/run_binary.cjs --swarm` (Chrome 158): Passed (`hostBytes: 14,624,824`, `guestBytes: 8,585,216`).
   - `node tests/run_binary.cjs --large` (Chrome 158, 5 participants): Passed (early playback `1.0–2.0 s`, seek recovery `5.0–9.1 s`, completion `123.7–128.8 s`, guest seeding `[1657, 1425, 1155, 1313]`).
   - `npm run benchmark`: Passed.
   - Microsoft Edge `159.0.4402.55` (`node tests/run_binary.cjs`): `browser_binary.cjs` passed; `browser_rooms.cjs` timed out on the headless CDP `clipboard-write: denied` fallback dialog test.
4. **M21–22 Documentation completed**: Created [TEST_PLAN.md](TEST_PLAN.md), [BENCHMARK_RESULTS.md](BENCHMARK_RESULTS.md), [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md), and [DEMO_GUIDE.md](DEMO_GUIDE.md); updated [BUG_TRACKER.md](BUG_TRACKER.md), [TEST_RESULTS.md](TEST_RESULTS.md), and [PROGRESS.md](PROGRESS.md).

## Remaining / External

- Hosted WAN and managed TURN server verification (requires authorized external TURN infrastructure).
- Note: Generated fixtures under `p2p-watch-party/test-output/tmp` are untracked/ignored and should not be committed.

## Original Windows machine

Run commands from p2p-watch-party. The large files are already under test-output/scale on E. The older small fixture directory is temporary. If absent, follow TEST_RESULTS.md to regenerate it. Do not store new large fixtures or browser profiles on the low-space system drive.

```powershell
$env:TEMP=(New-Item -ItemType Directory -Force ./test-output/tmp).FullName
$env:TMP=$env:TEMP
$env:MP4_FIXTURES=(Resolve-Path ./test-output/scale).Path
$env:SCALE_MIB='1024'
node tests/run_binary.cjs --scale
```

## Earlier implementation checkpoints

The first three checkpoints are f4fffa9 (gates and reproducible tooling), 2097833 (authority and persistence), aec8340 (transfer, scheduling and measurements). The application checkpoint 802deab contains additional fixes. Nothing was pushed or deployed.

- M0–3 preserved the starting application and established testable requirements and a local dependency install. M4–8 implemented authority, lifecycle, ICE diagnostics, 16 KiB blocks and four-block SHA-256 pieces. M9–11 added range-aware disk caching, pacing and swarm instrumentation. M12–17 exercised controller, compaction and SQLite behavior. M18–20 integrated the responsive exhibition UI and diagnostics. M21–22 are in verification, packaging and independent review.
- Independent review led to fixes for disclosure in RTC errors, stale guest advertisements, rejected video replacement, and rejected departure. On Chrome 158 the actual database aborts now preserve source and membership until retry. Verified page refresh, activation, local seek and guest EOF recovery. The default, progressive, sync, startup, network, eight-member and swarm suites all exited 0. Latest three-member comparison transferred 23,215,462 host bytes with advertisements blocked and 16,006,502 with guest seeding. See evidence/swarm-latest.json. The exhibition test and storage adapter tests passed separately.
