# Media pipeline

## Supported input

Use a local, non-fragmented MP4 with H.264 video and optional AAC audio. The host reads top-level box headers, locates the movie index (`moov`) even after media data (`mdat`), and checks decoding with a temporary HTML video element. The guest browser must also support the codecs. The probe checks the beginning of the video, so later corruption can still interrupt playback. A successful host probe cannot establish codec support on a remote machine.

| Input | Handling |
| --- | --- |
| Fast-start MP4 | Prioritize prefix and movie index. |
| MP4 with trailing index | Prioritize both prefix and index at its original file offset. |
| Fragmented MP4, WebM, other containers | Convert locally first. The host rejects these for playback. |
| Empty, malformed or unsupported MP4 | Reject during probing or display a decode error. |
| Binary test file with `.bin` suffix | Transfer and integrity testing only. |

With FFmpeg installed, an example local conversion command is `ffmpeg -i input.webm -map 0:v:0 -map 0:a:0? -c:v libx264 -pix_fmt yuv420p -c:a aac -movflags +faststart converted.mp4`. Use a new output filename. Compatible MP4 tracks can instead be remuxed with `ffmpeg -i input.mp4 -c copy -movflags +faststart remuxed.mp4`.

## File to peer

The protocol accepts files up to 2 GiB. This is an input bound. See the measured runs in the test report before choosing a demonstration file.

1. The host reads up to eight 64 KiB pieces per batch, hashes each with SHA-256, then waits for the matching SQLite commit acknowledgement before announcing the manifest. Prehashing defers the first transfer until the host has read the file once. The host retains the original File handle for subsequent reads.
2. One full verification piece comprises four logical 16 KiB transfer blocks. Only the last block may be short. Each frame carries a 48-byte header with media UUID, request ID, piece index and piece-relative byte offset. Smaller negotiated message limits can split a block. A frame cannot span two blocks.
3. The receiver verifies a whole piece against a digest from the current host. Requests can complete in different orders. Frames within a request use an ordered channel. Only successfully committed pieces become available to the player and other peers.
4. The scheduler prioritizes actual player requests, initialization bytes and estimated playback deadlines. Remaining work can use rarest-first selection. Guest uploads read the same committed cache used for playback.

## Browser cache

For each new guest file, call `ChunkStore.configure(meta)` after validating metadata. Call `await store.put(index, bytes)` only after verifying the piece. A true result means the write committed. A duplicate or obsolete write returns false. `await store.read(index)` yields an ArrayBuffer for a local piece or undefined for missing or replaced media. Hosts use `addOwned` to mark source pieces and read the original file directly.

| File size | Guest payload storage | Lifetime |
| --- | --- | --- |
| Up to 32 MiB | In-memory map | Current page and media generation |
| Over 32 through 64 MiB | One IndexedDB database per generation, opened lazily | Current page and media generation, including service worker restarts |
| Over 64 MiB | One temporary origin-private file per generation where supported. IndexedDB fallback without worker sync handles. | Same as above |

A dedicated worker owns the [synchronous file handle](https://developer.mozilla.org/en-US/docs/Web/API/FileSystemSyncAccessHandle). It checks the write length before publishing ownership. This cache has no crash durability guarantee. Web Locks separate active files from orphans. A guest that loses a piece sends a request-specific NO_PIECE. The requester removes that advertisement and can try another source.

Storage metrics count retained payload bytes. They exclude browser database overhead, metadata, decoding buffers, active transfers, transient reads and browser-managed disk caching. The manifest, availability and ownership indexes scale with piece count, bounded by 32,768 pieces at 2 GiB.

The [transaction completion event](https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction/complete_event) gates publication so a quota abort cannot advertise a piece. An unavailable or full database stops new downloads. Free browser storage and rejoin, or select a smaller file. No persistent-storage permission is requested. The browser may evict best-effort storage. Missing or truncated reads invalidate local ownership. A player request that fails after response headers can require a stream retry.

Replacement and ordinary page departure close the database and request deletion. A page retained in the browser back-forward cache keeps its generation. Crashes or abrupt tab closure can skip cleanup. Where [database enumeration](https://developer.mozilla.org/en-US/docs/Web/API/IDBFactory/databases) and [Web Locks](https://developer.mozilla.org/en-US/docs/Web/API/LockManager/request) are available, the next disk-backed transfer attempts to remove abandoned caches while skipping active generations. Clearing site data also clears these caches. Refreshing requires a fresh download.

## Progressive playback

The service worker serves range requests on the guest's own device under HTTPS or localhost. Each stream URL identifies one page-local session and media generation. The page responds to its own worker through a message port. The stream returns exact byte ranges and lets the native MP4 demuxer interpret the preserved container. A transfer block is independent of codec frame and playback boundaries.

Single satisfiable ranges receive HTTP 206. Invalid or multiple ranges receive 416. A stale session receives 410. The worker waits up to 15 seconds per video read or four seconds per ordinary fetch before reporting failure. A missing first piece can return 503. Later failures error the response body. Each page has at most 64 outstanding player requests. Cancellation, replacement and timeout prevent late disk reads from reaching an obsolete stream.

## Reproduction

Run from `p2p-watch-party` with an installed Chrome browser or set `CHROME_PATH`.

- `node --test tests/media_cache.test.js` checks admission, duplicates, delayed writes, replaced reads, injected quota failure and cancellation.
- `node tests/run_binary.cjs --media_cache` checks both ends of a 100 MiB OPFS file, writes 32 MiB plus one byte of deterministic data through the actual browser store, checks cross-piece and suffix reads via the worker, verifies isolation and waits for deletion. This isolates the storage adapter from network and decoder behavior.
- Use the separate `--progressive`, `--swarm` and `--large` suites with generated MP4 fixtures for WebRTC delivery, decoding and seeding evidence.
