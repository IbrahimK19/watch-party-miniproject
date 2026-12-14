# Reproduced defects and checks

| Problem | Change | Regression |
|---|---|---|
| Default checkout lacked SQLite binding | Clean native install from lockfile, untrack 636 stale dependency files | npm ci, restart |
| 16,336-byte media blocks | Separate payload from 48-byte header, never cross block boundaries | binary_transfer and swarm evidence |
| Inline upload gate broke parsing | Reserve after receiver selection in pumpUploads | Build syntax check and browser_rooms |
| Single-sided TURN detection could show a direct connection | Require selected pair and inspect both endpoints | network_policy |
| Host speed other than 1× caused repeated seeks | Restrict shared rate and verify received timeline | sync_math |
| Disk writes could outlive replacement | Commit before HAVE, reject obsolete generation | media_cache |
| Windows held DevToolsActivePort at launch | Retry expected startup errors with a deadline | Multi-process Chrome runner |
| Temporary disk full during initial network tests | Put disposable profiles, SQLite and scale fixtures under test-output on E | network-rerun.log and scale suite |
| Assumed benchmark improvements were reported as measurements | Replace arithmetic estimates with two measured transfer runs and deterministic clock replay | swarm.json and npm run benchmark |
| Storage and `/stream` 503 failures hid underlying cause; `cursor` TDZ in `sw.js` catch | Log `error.cause` in `app.js` `stopDownload`, declare `cursor` before `try` and log redacted read failure in `sw.js` | `browser_progressive`, `scale` 1024 & 2048 MiB |
| Headless Edge CDP `clipboard-write: denied` did not reject `writeText` | Documented as Edge headless CDP limitation in `KNOWN_LIMITATIONS.md`; `browser_binary` passed on Edge 159 | Edge `browser_binary` |

See SECURITY_REVIEW.md for the server review and TEST_RESULTS.md for open verification gaps.
