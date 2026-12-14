# Execution order

0–2. Preserve main, audit existing code, reconcile DR-03 with the synopsis, retain established range playback and JS runtime. Use the traceability matrix as the gate list.
3. Restore the lockfile installation, remove tracked dependency copies from the branch, reproduce browser races and set up checks.
4–6. Reverify lifecycle, signaling and transport, add host termination, protect origin and classify selected ICE paths.
7–11. Prove 16 KiB transfer boundaries, guest seeding and playable incomplete ranges. Add disk storage, pacing and cancellation.
12–17. Exercise controller under faults, distinguish telemetry clocks, test compaction and recovery and verify transactional ownership.
18–20. Add chat, room and player usability improvements and optional measurements. Verify permission and storage boundaries.
21–22. Run browser and Node regressions, compare baselines, package production, review and document open gates.

Use independent reviews for control, media and test design. The baseline already implements all core subsystems. Isolated fixes can be developed against existing interfaces after the relevant baseline passes. Recheck integration before claiming any milestone complete.
