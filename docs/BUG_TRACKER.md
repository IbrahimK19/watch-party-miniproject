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

See SECURITY_REVIEW.md for the server review and TEST_RESULTS.md for open verification gaps.
