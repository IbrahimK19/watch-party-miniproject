# Evolve the existing application

Accepted for this branch. Keep Express, ws, SQLite, browser ES modules and the Chrome DevTools Protocol harness. Their room, clock, hash and range fixtures exercise real code. Porting to React and replacing the harness would invalidate existing measurements without resolving the media constraints. Add strict TypeScript checks incrementally through JSDoc and runtime checks on untrusted input.

Use four 16 KiB transfer blocks per verified piece. SHA-256 work and inventory stay at the 64 KiB boundary. Leave decoding to the browser through service-worker HTTP ranges so trailing MP4 indexes work without remuxing. Above 32 MiB, commit verified pieces to session-specific IndexedDB before advertising them. Re-reading the file on the host avoids an extra copy. The host still prepares the complete manifest before transfer.

Keep one transactional room authority and separate reliable playback, unreliable timeline and bulk channels. On host loss, freeze collective controls and allow local playback from available data. No automatic election of an unverified media owner. Protect the server with origin checks, scoped invite capabilities, explicit TURN configuration and bounded histories.
