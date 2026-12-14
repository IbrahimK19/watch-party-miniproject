# Technical Exhibition Demonstration Guide

This guide describes how to run a live local demonstration of the Decentralized P2P Watch Party Platform (`p2p-watch-party`).

## Prerequisites

- **Node.js** (verified with Node `v24.21.0` / `v26.12.0` and npm `11.19.0`+)
- **Desktop Chrome** (or Chromium-based browser)
- **Local MP4 video** (non-fragmented H.264 MP4 with AAC audio, or a generated fixture from `tests/mp4_fixtures.cjs`)

## 1. Quick Start (Windows)

From the repository root:

```powershell
.\start-watch-party.cmd
```

To run the full static check, build, unit tests, and production smoke test before launching:

```powershell
.\start-watch-party.cmd --check
```

If port `3000` is already in use:

```powershell
$env:PORT = '3100'
.\start-watch-party.cmd
```

## 2. Manual Start (Any OS)

```sh
cd p2p-watch-party
npm ci
npm start
```

Verify the server is healthy at `http://localhost:3000/api/status` (returns JSON with `status: "ok"`, active room count, and protocol version).

## 3. Live Multi-Peer Demonstration Script

1. **Create Room (Host):**
   - Open `http://localhost:3000` in Chrome Profile 1.
   - Enter a display name (e.g., `Host`) and click **Create Room**.
   - Click **Share Room** and copy the complete invite URL (including the `#invite=...` capability fragment).

2. **Join Room (Guest 1 & Guest 2):**
   - Open Chrome Profile 2 (or an Incognito window) and paste the complete invite URL.
   - Enter a display name (e.g., `Guest 1`) and click **Join Room**.
   - Repeat in Chrome Profile 3 (`Guest 2`) to demonstrate multi-peer swarming.

3. **Start Progressive Playback:**
   - On the Host window, select or drag-and-drop a local MP4 file.
   - Click **Play**. Playback begins on guests as soon as initialization metadata (`moov`) and initial pieces verify — without waiting for full-file download.
   - If a guest browser blocks autoplay, click **Enable playback** in the guest window.

4. **Demonstrate Key Innovations:**
   - **Diagnostics Panel:** Open Diagnostics on Host and Guests to show:
     - WebRTC connection type (`Direct P2P` vs `TURN-Relayed`), WebSocket RTT, and WebRTC RTT.
     - Verified piece count (`64 KiB` SHA-256 pieces, `16 KiB` DataChannel blocks), buffer health, and playback rate (`0.92x`–`1.08x`).
     - Adaptive delta-compaction window (`250 ms`–`3000 ms`).
   - **Predictive Rate-Stretching Sync:** Observe guest `playbackRate` smoothly adjusting within `0.92x–1.08x` to correct small drift without hard-seeking.
   - **Torrent-Style Guest Seeding:** In a 3+ peer room, observe `Seeded` counters increasing on Guest 1 as it uploads verified pieces to Guest 2.
   - **Host Authority & Chat:** Test play/pause/seek from Host (propagates to all) and room-scoped chat.

5. **Cleanup:**
   - Press `Ctrl+C` in the server terminal to stop the Node.js server.
