# Deployment and recovery

The application requires one long-running Node process and a writable local SQLite volume. Keep one origin and one writer. A static host cannot run the WebSocket/SQLite service. Production must terminate TLS. This branch has only been tested locally.

## Local install

From p2p-watch-party run the following commands. Use Node 26.12 on Windows to reproduce the recorded run. The container and CI target Node 24 LTS. The native SQLite addon needs Python, node-gyp, Node headers and a C++ toolchain. Windows validation used Visual Studio 2022 and Python 3.12. Use a path with ample free space for test profiles.

```sh
npm ci
npm run migrate
npm run check
npm run smoke
npm run dev
```

Use http://localhost:3000 in a browser. npm start runs without file watching. To load a local environment file use `node --env-file=.env server.js`. Supply production secrets through the service manager. Never commit .env files.

## Build and run

```sh
npm run build
cd dist
npm ci --omit=dev
export NODE_ENV=production
export WATCH_ORIGIN=https://watch.example.org
export WATCH_DB=/var/lib/watch/rooms.sqlite
node tools/migrate.cjs
node server.js
```

The build copies the static ES modules, worker, server, lockfile and migration runner. Keep the database outside dist. Before upgrading, stop admission and take a consistent SQLite backup including any WAL contents. The repository applies versioned migrations in one immediate transaction at startup. The migration command also checks integrity. For rollback, stop the service and restore a compatible backup and program together. Never open the same live file from two service replicas.

Alternatively run the following from p2p-watch-party with Docker installed. Use an approved Node image and review the workflow in your environment before deploying.

```sh
docker build -t watch-party .
docker run --name watch-party --restart unless-stopped -p 127.0.0.1:3000:3000 -v watch-state:/var/lib/watch -e WATCH_ORIGIN=https://watch.example.org watch-party
```

Terminate HTTPS and forward WebSocket upgrades. For example, with Caddy on the same host and DNS for the domain, use this Caddyfile.

```
watch.example.org {
    reverse_proxy 127.0.0.1:3000
}
```

Set upstream idle timeouts above the 30-second ping interval. Restrict the origin at the edge, limit new connections and room creation, protect access logs and keep raw signaling frames out of logs. The user interface selects WSS on HTTPS. Forward the original Origin header unchanged. Test GET /api/status for HTTP 200 and status online. It exposes counts only. Send SIGTERM for shutdown. Server diagnostics go to stdout and stderr. Configure retention and access restrictions in the process manager. The service has no external telemetry exporter.

| Variable | Behavior |
|---|---|
| PORT | HTTP/WS port, defaults to 3000 |
| NODE_ENV | production requires a pinned HTTPS origin |
| WATCH_ORIGIN | Exact origin with optional nonstandard port and no trailing slash. Local development accepts loopback browser origins and originless Node tests. |
| WATCH_DB | Persistent database file. Defaults to data/rooms.sqlite under the application. Reserve space for WAL, keep permissions private and monitor disk space. |
| WATCH_COMPACTION | Defaults on. Set off only for baseline comparisons. |
| WATCH_STUN_URLS | Comma-separated stun or stuns URLs. Empty by default. |
| WATCH_TURN_URLS | Comma-separated turn or turns URLs. Empty disables TURN. |
| WATCH_TURN_SECRET | At least 32 bytes, shared with a coturn REST-credential deployment. Members receive a one-hour credential. Configure firewall, relay ports, DNS, certificates and quotas separately. |

## Troubleshooting

- For an origin rejection, compare scheme, host and port to WATCH_ORIGIN. Plain LAN HTTP lacks the secure context required for guest streaming.
- For unavailable direct peers, configure STUN and TURN and inspect both selected ICE endpoints in diagnostics. A relay consumes server bandwidth. Rejoin for new credentials if expired. TURN service and cross-network NAT traversal require external verification.
- For storage failures, check free space on the profile and SQLite volumes independently. Close inactive sessions, free space and rejoin. Restarting the server revokes authority for active media. Guests with enough bytes can continue locally. Start a new room to restore collective playback.
- For blocked autoplay use Enable synchronized playback. For unsupported containers follow MEDIA_PIPELINE.md. A guest joining without an invitation needs the complete URL including its fragment.
