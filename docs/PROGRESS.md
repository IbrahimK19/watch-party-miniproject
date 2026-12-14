# Continuation checkpoint · 14 December 2026

**Current request** Make this project runnable and resumable in Antigravity or any other model before the current coding session ends. Open the root directory. Follow [START_HERE.md](../START_HERE.md) for the launcher, quick demo and continuation prompt. The assignment is embedded in [ENGINEERING_BRIEF.md](ENGINEERING_BRIEF.md). No Codex attachment or conversation is needed.

## Verified snapshot

The current application commit is `802deab` on `engineering/verified-watch-party`. Main is preserved at b6b8ecd. Do not overwrite this work with the older public repository. No push, deployment or public tunnel. Git metadata is available in the original workspace only. If a ZIP copy lacks Git history, preserve a baseline locally before additional edits.

M0–20 have working implementations with partial platform coverage. M21–22 remain open for verification and release documentation. See [current test results](TEST_RESULTS.md) for exact tests and limitations. The Windows launcher passed its full --check path. A fresh archive of the app passed npm ci, check, schema 2 migration and integrity check, production-only dependency installation, production smoke and audit. Earlier an empty archive caused npm to resolve its parent folder. Dependencies were restored and the checks repeated. Verify package.json, package-lock.json and npm prefix before any clean install. Stop only the project's own processes first.

## Next actions in order

1. Both large-file tests exited 1, and all project test processes have stopped. Start with the 2 GiB browser storage failure. Chrome reported a 10 GiB profile quota, the host prepared in 12,436 ms, and the guest stalled after 1,441,792 bytes with HTTP 503 and a generic storage error before playback. No full-file digest. Inspect the underlying error and worker deadlines in public/js/chunk-store.js and file-worker.js. Do not assume a quota problem. Reproduce with the commands below and $env:SCALE_MIB='2048'. See evidence/scale-summary.log. The original raw logs were preserved locally in p2p-watch-party/test-output/session-logs.
2. Investigate the Chrome /stream HTTP 503 in the 1 GiB run. All 16,384 pieces matched the source, playback recovered, but the no-browser-errors assertion failed. Keep this assertion. Log first range, piece availability, scheduler demand and worker timeouts with session identifiers redacted. Reproduce before making changes. See public/sw.js, public/js/player-stream.js, public/js/app.js and tests/browser_scale.cjs. The initial combined run also hit a host preparation timeout. Independent profiles prepared 1 GiB in 6.444 s. Use fresh profiles per size.
3. Rerun the affected browser suites and the 5-participant --large case. Recheck failure scenarios 4, 19, 22, 24 and 26 from section 22 of the brief with direct evidence. Retry Edge if available. Verify hosting and TURN only with authorized infrastructure. Do not claim production readiness.
4. Finish the test plan, benchmark report, open-issue register, protocol specification, traceability, limitations and demonstration guide required by sections 24 and 29. Replace historical performance assumptions with measured results. Original readmes, older progress reports and the early protocol proposal refer to earlier versions. Follow the active implementation and dated evidence.
5. Record new evidence and open issues here, run check and smoke, and save local Git checkpoints. Do not commit generated profiles, movies, local databases, secrets or live transcripts.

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
