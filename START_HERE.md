# Run the watch party or continue development

Open the **whole folder containing this file** in Antigravity or any editor. This is a normal Node.js project. It runs independently of the coding assistant. On the original PC use `E:\watch_party_project`. When moving machines, extract the portable ZIP to a writable local folder first.

## Windows

Double-click **start-watch-party.cmd**. The first launch installs the locked dependencies if needed. Wait for the server startup message, then open [localhost on port 3000](http://localhost:3000). Keep the terminal open. Stop with Ctrl+C. Use a separate browser profile or private window for a guest.

1. Create a room as host. Copy the complete invite, including its fragment, and open it in the guest window.
2. Join as guest. On the host choose a local H.264 MP4 with AAC audio and start playback. If prompted, enable playback in the guest window.
3. Open diagnostics to compare the direct or relayed connection, verified pieces, buffer and drift. Add a third profile to see guest seeding.

In PowerShell, `.\start-watch-party.cmd --check` runs lint, type checks, build, automated tests and production smoke. If port 3000 is busy set `$env:PORT='3100'` in the terminal and run `.\start-watch-party.cmd` there. Open localhost on that port. Only use localhost for this local demonstration.

## Other systems and manual startup

Install Node.js with npm. Windows verification used Node 26.12.0 and npm 11.20.0. A native SQLite build can require Python and a C++ toolchain. Use a current desktop Chrome browser. FFmpeg is only needed for generating test fixtures or converting unsupported movies.

```sh
cd p2p-watch-party
npm ci
npm start
```

On Windows use `npm.cmd` if PowerShell blocks npm scripts. Run `npm ci` once in a fresh copy or after changing Node versions, with this project's servers and tests stopped. It replaces local dependencies. The server migrates the local SQLite file on startup. Default recordings of room state go under p2p-watch-party/data. The ZIP excludes that data, Git history, generated media, temporary profiles, dependencies, environment secrets and build output. A fresh copy starts with empty rooms. For remote HTTPS/WSS and STUN/TURN see [deployment notes](docs/DEPLOYMENT.md).

## Paste this into the new coding assistant

> Continue the existing watch party in this open folder. Read START_HERE.md, AGENTS.md and docs/PROGRESS.md first, then docs/SYNOPSIS.md and docs/ENGINEERING_BRIEF.md. Use the current working files. Preserve local changes and stay on the engineering branch if Git is present. Do not reclone, reset, push or deploy. Check for running project tests and read their logs before starting duplicates. Launch the app locally, verify /api/status, and continue from the first unfinished verification gate. Record actual passes, failures and next actions in docs/PROGRESS.md after each milestone.

## Where to resume

- [Latest checkpoint](docs/PROGRESS.md) and [verification record](docs/TEST_RESULTS.md) take precedence over earlier historical reports and README measurements.
- [Original assignment](docs/ENGINEERING_BRIEF.md), [academic synopsis](docs/SYNOPSIS.md), [requirements](docs/REQUIREMENTS.md), [traceability](docs/REQUIREMENTS_TRACEABILITY.md).
- [Architecture](docs/ARCHITECTURE.md), [media](docs/MEDIA_PIPELINE.md), [security review](docs/SECURITY_REVIEW.md) and [test evidence](docs/evidence/).
- The desktop application uses browser ES modules, Node, WebSockets, WebRTC, service-worker ranges and SQLite. No model API key or coding assistant subscription is needed to run it. No hosted environment has been provisioned. Handing over source does not transfer running processes, browser sessions or chat history.
