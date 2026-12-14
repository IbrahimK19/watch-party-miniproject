# Known Limitations and Supported Configurations

This document records verified boundaries, browser/media constraints, and unverified external environments for `p2p-watch-party`.

## 1. Supported Browsers and Platforms

- **Primary verified browser:** Desktop Chromium / Google Chrome (`158.0.8127.108` on Windows 11/10) with Service Workers, WebRTC DataChannels, and Origin Private File System (`FileSystemSyncAccessHandle` in Dedicated Worker).
- **Microsoft Edge (`159.0.4402.55` on Windows):** Verified for binary DataChannel transfer and SHA-256 verification (`browser_binary.cjs`). In headless CDP automation, `Browser.setPermission('clipboard-write', 'denied')` did not cause `navigator.clipboard.writeText` to reject, so the manual-copy fallback dialog test in `browser_rooms.cjs` timed out under Edge CDP.
- **Unverified browsers:** Firefox, Safari, mobile browsers (iOS/Android), and non-secure (`http://` non-localhost) origins (Service Workers require HTTPS or `localhost`).

## 2. Media Format and Playback Constraints

- **Supported format:** Non-fragmented MP4 (`video/mp4`) with browser-decodable video/audio codecs (e.g., H.264 + AAC, or silent H.264 MP4).
- **Trailing `moov` index:** Supported (`watch-tail.mp4` verified); however, startup requires fetching the trailing `moov` range before playback can begin.
- **Fragmented MP4 (`moof`), WebM/MKV/AVI, and unsupported codecs:** Rejected at file selection (`movieIndex` / `checkMp4` in `public/js/player-stream.js`) with an explicit format message.
- **No transcoding or ABR:** The platform does not transcode video on a central server or generate adaptive-bitrate (ABR) variants. If a guest's physical download throughput is below the video's sustained bitrate, playback will stall and buffer until enough pieces arrive.

## 3. Storage and File Size Limits

- **Memory threshold:** Files `<= 32 MiB` are stored in memory (`ChunkStore`). Files `> 32 MiB` use disk backing (`IndexedDB` up to `64 MiB`, and OPFS `FilePieces` worker above `64 MiB` when `navigator.locks`, `Worker`, and `navigator.storage.getDirectory` are available).
- **Verified large-file scale:** Tested up to **2048 MiB (2 GiB)** on Windows Chrome with OPFS (`100`, `500`, `1024`, and `2048 MiB` verified with full SHA-256 readback). Files larger than 2 GiB have not been tested.
- **Storage quota:** If browser storage quota is exhausted, `ChunkStore` surfaces `QuotaExceededError` and halts download rather than falling back to unbounded RAM.

## 4. Networking, Mesh Capacity, and External Infrastructure

- **Loopback vs WAN:** Automated browser suites run on `127.0.0.1` loopback with synthetic delays/blackouts. Loopback tests do not establish WAN NAT traversal, physical-device behavior, or managed TURN relay throughput.
- **TURN relay:** STUN/TURN configuration hooks exist (`TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL`), and ICE candidate pair inspection distinguishes direct vs relayed connections. Live external TURN server verification requires provisioned TURN credentials and remains unverified in local runs.
- **Mesh capacity:** Tested up to **8 participants** (1 host + 7 guests) locally (`browser_eight.cjs`). Full-mesh WebRTC peer connections scale quadratically (`O(N^2)`), so practical room size is intentionally capped at 8.
- **Host dependency:** If the original host departs before all pieces are distributed, remaining guests can continue sharing pieces already present in the swarm, but pieces held only by the departed host cannot be recovered.
