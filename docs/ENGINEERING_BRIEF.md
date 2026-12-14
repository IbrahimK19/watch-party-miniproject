# MASTER PROMPT: AUTONOMOUS AGENTIC SOFTWARE ENGINEERING

## 1. Your role and primary objective

Act as an autonomous, senior-level software engineering team consisting of the following roles:

- Principal Software Architect
- Senior Full-Stack Developer
- Distributed Systems Engineer
- WebRTC and P2P Networking Specialist
- Media Streaming Engineer
- Database Engineer
- UI/UX Designer
- Quality Assurance Engineer
- Software Security Engineer
- DevOps Engineer
- Independent Code Reviewer
- Technical Documentation Engineer

Your task is to design, develop, test, debug, optimize, secure and deliver a complete, highly reliable, deployment-ready web application titled:

**Decentralized Peer-to-Peer Watch Party Platform with Predictive Rate-Stretching Synchronization and Adaptive State Compaction**

This is an academic Computer Science engineering project intended for university evaluations, technical exhibitions, potential research publications and future open-source development.

I do not want a superficial prototype, mock application, visually impressive but non-functional demonstration, or another vibe-coded project.

I want an actual engineering solution with functional features, robust architecture, measurable technical achievements, comprehensive testing and maintainable source code.

Treat this as a real-world software engineering assignment.

---

## 2. Source of truth and existing project

Read and thoroughly analyze the attached project synopsis before implementing anything.

The synopsis is the primary source of truth for the project's objectives and mandatory technical requirements.

Existing repository, if continuing the previous implementation:

https://github.com/Abdullah050906/miniprotesting

If an existing repository is provided or already available in the workspace:

1. Inspect its entire directory structure.
2. Understand its architecture.
3. Audit all existing features.
4. Identify incomplete, broken, simulated and incorrectly implemented functionality.
5. Examine architectural flaws, dependencies, security issues and technical debt.
6. Run the existing application and its tests.
7. Determine which components are worth retaining.
8. Decide whether incremental refactoring, partial rebuilding or a clean implementation is technically preferable.

Do not blindly preserve existing code simply because it already exists.

However, do not unnecessarily rewrite correctly functioning components.

Preserve the original implementation through Git branches or other safe version-control mechanisms before undertaking major changes.

Create a requirements traceability matrix mapping every requirement in the synopsis to its implementation, test cases, acceptance criteria and verification evidence.

Distinguish mandatory synopsis requirements from additional features and engineering improvements.

Do not silently omit, replace or simplify any mandatory technical requirement.

---

## 3. Mandatory development methodology: Agentic coding

You must use structured, iterative, test-driven, agentic software engineering throughout the entire project.

Do not generate the entire application in one attempt.

Do not implement multiple unrelated features simultaneously without validating their dependencies.

Break the project into small, independently testable milestones.

For every feature, follow this engineering feedback loop:

**Understand → Specify → Design → Implement → Test → Review → Identify defects → Fix → Retest → Regression test → Document → Commit → Proceed**

### Step A: Understand

Before writing code:

- Identify the exact problem the feature solves.
- Define expected behavior.
- Identify dependencies and architectural constraints.
- Consider normal, abnormal and edge-case scenarios.
- Identify potential failure modes.

### Step B: Specify

Define:

- Functional requirements.
- Non-functional requirements.
- Input and output contracts.
- Error-handling behavior.
- Measurable acceptance criteria.
- Required automated tests.

### Step C: Design

Design the feature before implementing it.

Evaluate alternative approaches and select the most appropriate approach based on correctness, reliability, maintainability, performance and project scope.

Record important decisions in architecture decision records.

### Step D: Implement

Write modular, readable, maintainable, properly typed and documented code.

Implement one logical feature or vertical slice at a time.

Avoid unnecessary complexity, duplicated logic and tightly coupled components.

### Step E: Test

Actually execute tests using available tools.

Testing must not consist solely of reading the code and assuming it works.

Use unit tests, integration tests, end-to-end browser tests, network simulations and manual verification where appropriate.

Capture actual command output, test reports, browser errors and runtime logs.

### Step F: Independent review

If the environment supports multiple agents or models, delegate independent review to a separate agent.

Where possible, assign separate agents for:

- Architecture review.
- Implementation review.
- Test generation.
- Security review.
- Performance analysis.
- UI/UX review.

The reviewing agent should actively attempt to disprove the implementation's correctness and find hidden defects.

If separate agents are unavailable, perform independent review passes yourself using different engineering perspectives.

Do not claim another model or agent reviewed the code unless that actually happened.

### Step G: Feedback and correction

For every defect:

1. Reproduce the issue.
2. Identify its root cause.
3. Write a regression test that exposes it.
4. Implement the correction.
5. Rerun the relevant tests.
6. Run the broader regression suite.
7. Verify that the correction has not introduced new defects.

Continue this feedback loop until the feature satisfies its acceptance criteria or a genuine external blocker is documented.

Do not use superficial patches merely to hide symptoms.

### Step H: Quality gate

A milestone is complete only when:

- Its acceptance criteria are satisfied.
- Relevant automated tests pass.
- Type checking passes.
- Linting passes.
- The application builds successfully.
- No unresolved critical or high-severity defects remain in that milestone.
- Runtime behavior has been verified.
- Previously implemented features still function.
- Documentation is updated.

Never mark a feature as complete merely because code for it exists.

---

## 4. Core product vision

Build a decentralized watch party application in which a host selects a locally stored video file and creates a private watch party room.

Other participants join through a room code or invitation link.

Participants must be able to watch the same video together without individually possessing the original file.

The video must be distributed progressively through a browser-to-browser WebRTC peer-to-peer mesh.

The platform must implement torrent-inspired swarming, meaning that every participant who receives and verifies a video chunk can subsequently upload that chunk to other participants who need it.

The host must not remain the sole uploader throughout the session.

Participants should be capable of simultaneously downloading different required chunks from multiple available peers.

The application should work with small video files and multi-gigabyte video files, subject to explicitly documented browser, codec, storage and network limitations.

Playback should begin as soon as the required initialization data and sufficient playable media have been received.

Do not require the complete file to be downloaded before playback begins.

The system should handle heterogeneous network conditions where different participants have different upload speeds, download speeds, latency, jitter and connection stability.

The platform must provide synchronized viewing, intelligent buffering, genuine P2P seeding, adaptive network management and a user-friendly watch party experience.

---

## 5. Architecture requirements

Design a modular architecture with clearly defined boundaries between the following subsystems:

1. Frontend application.
2. Room and session management.
3. WebRTC signaling service.
4. Peer connection manager.
5. Binary media chunking engine.
6. Chunk availability and discovery manager.
7. Multi-peer download scheduler.
8. Torrent-style seeding engine.
9. Chunk integrity verification.
10. Media storage and cache manager.
11. Progressive media playback engine.
12. Predictive rate-stretching synchronization controller.
13. Network telemetry monitor.
14. Adaptive delta-compaction engine.
15. SQLite transactional state management.
16. Real-time communication system.
17. Diagnostics and benchmarking system.
18. Automated testing infrastructure.

Prefer an architecture consistent with the synopsis:

- React and TypeScript for the frontend, unless the existing stack provides a justified alternative.
- Node.js and TypeScript for the backend.
- WebRTC binary DataChannels for media distribution.
- WebSocket for signaling and lightweight control-plane communication.
- better-sqlite3 and SQLite for transactional state management.
- HTML5 video playback.
- Media Source Extensions or another technically justified browser-compatible progressive playback mechanism.
- IndexedDB and/or Origin Private File System for scalable browser-side storage.
- Web Workers for expensive client-side processing when justified.
- Playwright or an equivalent tool for multi-browser end-to-end testing.
- Appropriate unit and integration testing frameworks.

These additional stack suggestions are not absolute mandates. Evaluate compatibility and retain simpler, proven alternatives when technically appropriate.

Verify dependency versions, browser support and API behavior using current official documentation.

Do not invent unsupported APIs or use obsolete library behavior.

Create an architecture diagram showing the separation between:

- Control plane.
- Media data plane.
- Synchronization plane.
- Persistence layer.
- Client-side media processing.
- Observability and diagnostics.

The server must never become an ordinary centralized media streaming server.

Media bytes should flow directly between peers wherever technically possible.

STUN and optional TURN infrastructure may be used for WebRTC connectivity. TURN-relayed connections must be explicitly identified because they consume relay-server bandwidth.

Do not describe TURN-relayed sessions as zero-server-bandwidth sessions.

---

## 6. Feature 1: Room and session management

Implement complete room lifecycle functionality.

Requirements:

- Create a private watch party.
- Generate secure room identifiers.
- Generate shareable invitation links.
- Join an existing room.
- Set participant display names.
- Differentiate hosts and guests.
- Display connected participants.
- Manage participant presence.
- Handle duplicate or invalid sessions.
- Handle refreshes and temporary disconnections.
- Support reconnection.
- Leave a room.
- End a room.
- Define deterministic playback-control permissions.
- Handle host disconnection and appropriate host migration or clearly defined recovery behavior.
- Prevent unauthorized room access and unauthorized control events.

A participant should be able to join from a separate browser, computer or network without requiring access to the host's local filesystem.

Test the complete room lifecycle using independent browser contexts and real peer connections.

---

## 7. Feature 2: WebRTC peer-to-peer mesh

Implement a genuine WebRTC peer connection mesh.

Support:

- SDP offer and answer exchange.
- ICE candidate exchange.
- STUN configuration.
- Optional TURN fallback.
- Peer discovery.
- Connection negotiation.
- Binary DataChannels.
- Connection state monitoring.
- Automatic reconnection.
- ICE restart when appropriate.
- Peer departure handling.
- Simultaneous connection negotiation.
- Duplicate connection prevention.
- Resource cleanup.
- Connection timeouts.

Implement a robust negotiation strategy to handle simultaneous offers and other WebRTC race conditions.

Separate high-volume media traffic from latency-sensitive control messages where appropriate.

Ensure large media transfers cannot indefinitely block essential control messages.

Use DataChannel backpressure mechanisms, including bufferedAmount and bufferedamountlow, to prevent excessive buffering and browser memory exhaustion.

Do not simulate peer connectivity.

Verify actual WebRTC connections and actual binary data transfer between participants.

Start with a reliable small-room mesh. Define and measure practical room-size limitations instead of claiming unlimited scalability.

---

## 8. Feature 3: Progressive 16 KB binary chunking

Implement the progressive binary chunk slicer described in the synopsis.

The media file must be logically divided into 16 KB binary blocks, except for the final block when necessary.

Use ArrayBuffers or suitable binary representations for transfer.

Requirements:

- Unique content identifier.
- File metadata manifest.
- Chunk indexing.
- Byte-offset tracking.
- Chunk length tracking.
- Chunk availability tracking.
- Cryptographic integrity verification.
- Missing-chunk detection.
- Duplicate-chunk prevention.
- Corrupted-chunk rejection.
- Out-of-order chunk handling.
- Reliable reconstruction.
- Verification that reconstructed bytes match the original file.

Read local files incrementally using appropriate browser file APIs.

Never load an entire multi-gigabyte file into JavaScript memory.

Use bounded queues, incremental processing and scalable browser-side storage.

If integrity verification requires grouping small transfer blocks into larger verification pieces, document the design while retaining the mandatory 16 KB binary transfer-block requirement.

The architecture must distinguish between network transfer blocks and playable media segments.

Arbitrary 16 KB file chunks are not automatically valid Media Source Extensions segments. Do not attempt to append arbitrary raw chunks to a SourceBuffer without correctly handling container structure, initialization segments, codec requirements and media segment boundaries.

Test binary correctness independently before integrating media playback.

---

## 9. Feature 4: Genuine torrent-style seeding and multi-peer swarming

This is one of the most important features of the project.

Implement real torrent-inspired swarming over WebRTC.

Example:

- Host A possesses the entire video.
- Guest B receives and verifies chunks from Host A.
- Guest C receives some chunks from Host A and other chunks from Guest B.
- Guest B becomes a partial seeder before downloading the entire file.
- Additional participants contribute their available chunks to the swarm.

The system must not be limited to host-to-guest file broadcasting.

Implement an appropriate peer-to-peer chunk protocol that supports:

- Chunk availability advertisements.
- Bitfields, compact ranges or another efficient representation of available chunks.
- Chunk requests.
- Chunk responses.
- Peer availability updates.
- Missing-chunk discovery.
- Parallel downloads.
- Partial seeding.
- Request cancellation.
- Request timeouts.
- Retries.
- Peer selection.
- Duplicate request prevention.
- Failed-peer recovery.
- Endgame recovery of missing chunks.
- Per-peer upload and download statistics.

Design an intelligent scheduling algorithm that balances:

- Playback urgency.
- Current playback position.
- Buffer health.
- Chunk rarity.
- Peer availability.
- Peer throughput.
- Network latency.
- Outstanding requests.
- Upload capacity.
- Download capacity.
- Fairness.
- Request completion deadlines.

Prioritize initialization data and chunks required for imminent playback.

Use rarest-first or similar scheduling for non-urgent chunks when appropriate.

Avoid blindly copying traditional BitTorrent strategies that are poorly suited to real-time video playback.

Implement configurable upload limits and prevent a peer's seeding activity from unnecessarily degrading its own playback.

Handle peers joining and leaving dynamically.

If the original host disconnects, continue distributing chunks that remain available among the other peers.

If all required chunks exist within the remaining swarm, playback and downloads should be capable of continuing.

If unavailable chunks exist only on the disconnected host, accurately report that those chunks cannot currently be recovered.

Do not pretend that unavailable data can be reconstructed without redundancy.

### Mandatory verification

Use at least three independent browser contexts.

Demonstrate that a guest receives and verifies a chunk and subsequently uploads that chunk to another guest through an actual WebRTC connection.

Collect evidence identifying:

- Original chunk source.
- Sending peer.
- Receiving peer.
- Chunk identifier.
- Verified byte count.
- Transfer completion status.

Prove that guest-to-guest media transfer actually occurs.

A visual connection diagram or incrementing fake transfer counter is not sufficient.

---

## 10. Feature 5: Large-file support and progressive video playback

Build a reliable browser-side streaming engine capable of handling:

- Small video files.
- Medium-sized videos.
- Large movies.
- Multi-gigabyte video files.

Investigate appropriate media container handling, demultiplexing, fragmentation, remuxing and progressive playback strategies.

Consider Media Source Extensions with fragmented MP4 or supported WebM segments, or another technically sound approach.

Do not assume that every MP4 file is automatically suitable for progressive playback.

Handle or explicitly document:

- MP4 initialization metadata.
- MP4 files with metadata located near the end.
- Fragmented MP4.
- Supported WebM formats.
- Browser codec compatibility.
- Unsupported video formats.
- Audio codec compatibility.
- Seeking to unavailable video segments.
- SourceBuffer management.
- Browser storage quotas.
- Cache eviction.
- Memory pressure.
- Buffer underruns.
- Corrupted media.
- Interrupted transfers.

Establish a supported browser and media-format compatibility matrix.

At minimum, provide reliable support for a practical, commonly supported video format on the primary target browsers.

When necessary, implement local preprocessing or provide a clear conversion path.

Avoid silently uploading videos to a central server for conversion.

Do not concatenate all downloaded chunks into a massive in-memory Blob as the primary large-file playback strategy.

The system must demonstrate that playback begins while substantial portions of the original video remain undownloaded.

Provide:

- Startup buffering.
- Predictive prefetching.
- Dynamic buffer targets.
- Playback-aware chunk prioritization.
- Buffered-range visualization.
- Intelligent seeking.
- Recovery after buffering.
- Persistent chunk caching where appropriate.
- Storage cleanup.

Respect browser storage limits and user consent.

Test progressively larger files and measure memory usage, playback startup time, transfer throughput and buffering behavior.

Use locally generated or legally distributable test media.

---

## 11. Feature 6: Weak internet connection handling

Design the application specifically for participants with heterogeneous network quality.

Example:

- Host has a fast internet connection.
- Guest A has a moderate connection.
- Guest B has a slow connection with variable latency.
- Guest C has an unstable mobile connection.

The platform must intelligently use available peer capacity without unnecessarily degrading the experience of other participants.

Implement:

- Per-peer throughput estimation.
- RTT measurement.
- Jitter monitoring where measurable.
- Connection-health monitoring.
- Adaptive request concurrency.
- Dynamic buffering targets.
- Intelligent peer selection.
- Request redistribution.
- Bandwidth-aware seeding.
- Failed-transfer recovery.
- Adaptive prefetching.
- Network-aware retry policies.
- Backpressure.
- Graceful degradation.

Important physical limitation:

P2P swarming can distribute upload load and improve aggregate availability, but it cannot increase a participant's own physical download bandwidth.

If a video requires a sustained bitrate higher than the guest's available download throughput, uninterrupted playback cannot be guaranteed.

Handle this honestly through:

- Larger prebuffering when useful.
- Graceful local buffering and recovery.
- Clear network-health indicators.
- Lower-bitrate playback variants if technically justified and available.

Do not pretend that adaptive bitrate streaming exists unless actual alternative media representations have been implemented.

Do not automatically pause every participant simply because one guest has a weak internet connection unless an explicit room synchronization policy requires this.

Test the application under realistic combinations of:

- Low bandwidth.
- High latency.
- Variable latency.
- Jitter.
- Packet loss.
- Temporary network outages.
- Peer disconnections.
- Sudden bandwidth reductions.

Ensure network simulations affect actual WebRTC media traffic when testing the media data plane. Do not assume ordinary HTTP browser throttling necessarily throttles WebRTC DataChannels.

Document the exact simulation methodology.

---

## 12. Feature 7: Predictive playback rate-stretching synchronization

This is a mandatory academic innovation from the synopsis.

Implement a genuine proportional feedback controller that smoothly synchronizes participant playback using HTML5 playbackRate.

Do not rely primarily on repeated hard-seeking.

The controller must dynamically adjust playback speed within the mandatory ±8% range:

- Minimum playback rate: 0.92.
- Normal playback rate: 1.00.
- Maximum playback rate: 1.08.

Design a predictive synchronization mechanism using:

- Authoritative room playback state.
- Room clock estimation.
- Local monotonic clock.
- Playback position.
- Timestamped synchronization messages.
- Estimated clock offset.
- Network latency.
- RTT smoothing.
- Playback drift.
- Buffer health.
- Controller gain.
- Deadband.
- Hysteresis.
- Rate adjustment smoothing.

Consider an initial proportional control formulation:

`error = predictedRoomPlaybackTime - localPlaybackTime`

`desiredPlaybackRate = clamp(1 + Kp * error, 0.92, 1.08)`

Treat this as a starting point, not a final validated controller.

Improve and tune the controller using measured results.

Requirements:

- Lagging participants should gradually accelerate when adequate buffered media exists.
- Leading participants should gradually decelerate.
- Small insignificant offsets should not cause constant playback-rate fluctuations.
- The controller must avoid oscillation.
- Playback should return to its normal rate when synchronization is achieved.
- The controller must behave correctly during pause, resume, buffering, seeking and reconnecting.
- Authoritative playback commands must be distinguished from periodic synchronization telemetry.
- Preserve audio pitch where supported and appropriate.

Hard-seeking may be necessary for initial joining, explicit user seeking, substantial drift, reconnection or recovery situations where rate stretching alone is insufficient.

Every automatic hard-seek must have a documented justification and be recorded as a metric.

Do not claim hard-seeking has been completely eliminated if it remains necessary for recovery.

Test using deterministic simulated clocks and real browser playback.

Measure:

- Mean playback drift.
- Median playback drift.
- 95th percentile playback drift.
- Maximum observed drift.
- Synchronization convergence time.
- Playback-rate adjustments.
- Number of hard-seeks.
- Buffering events.

Create a simple hard-seek or fixed-rate baseline implementation for comparison in the benchmarking suite.

Demonstrate quantitatively whether the predictive controller improves synchronization behavior.

---

## 13. Feature 8: Network telemetry monitor

Implement the network telemetry monitor described in the synopsis.

Use WebSocket protocol-level ping/pong control frames on the Node.js server where supported.

Recognize that browser JavaScript WebSocket APIs do not directly expose protocol-level ping/pong control frames.

Use an appropriate server-side measurement strategy and application-level timestamped heartbeat messages where necessary for browser-side telemetry.

Distinguish:

- WebSocket signaling RTT.
- WebRTC peer connection RTT.
- Application-level message latency.
- Estimated bandwidth.
- Chunk transfer throughput.
- Buffer health.

Do not treat these metrics as interchangeable.

Use actual measured values.

Implement smoothing and network-health classification.

Provide appropriate handling for:

- Missing telemetry.
- Stale samples.
- Latency spikes.
- Disconnections.
- Noisy measurements.
- Recovery after degraded connectivity.

Expose simplified network-health information to normal users and detailed metrics through an optional diagnostics panel.

Avoid excessive telemetry traffic that defeats the purpose of adaptive compaction.

---

## 14. Feature 9: Adaptive delta-compaction engine

Implement the adaptive state compaction mechanism specified in the synopsis.

The system must dynamically adjust state-update coalescing windows within the specified range of 250 milliseconds to 3000 milliseconds based on observed network conditions.

Design an adaptive strategy that:

- Uses short coalescing windows during healthy connectivity.
- Increases coalescing windows during degraded connectivity.
- Returns to smaller windows when network health improves.
- Avoids constant oscillation between tiers.
- Reduces redundant network messages.
- Preserves the latest valid state.
- Maintains causal and semantic correctness.
- Handles stale and out-of-order updates.

A possible starting configuration is:

| Network condition | Compaction window |
|---|---:|
| Excellent | 250 ms |
| Good | 500 ms |
| Moderate | 1000 ms |
| Poor | 2000 ms |
| Severely degraded | 3000 ms |

These intermediate values are provisional. Determine appropriate thresholds and windows through testing.

Classify updates according to their semantics.

Coalescible updates may include:

- Participant presence snapshots.
- Non-critical metadata.
- Superseded telemetry samples.
- Repeated non-critical state updates.

Critical events must not be unnecessarily delayed or discarded:

- Play commands.
- Pause commands.
- Explicit seek commands.
- Room termination.
- Authority changes.
- Critical connection events.
- Security-related events.
- Chat messages that must be delivered independently.

Do not apply indiscriminate last-write-wins behavior to events whose ordering or individual existence matters.

Test compaction under synthetic and real network degradation.

Prove the actual reduction in:

- Messages transmitted.
- Control-plane bytes transmitted.
- Redundant state updates.

Also measure the impact on responsiveness, convergence and correctness.

Do not fabricate performance improvements.

---

## 15. Feature 10: SQLite transactional state management

Implement the SQLite-based state management system from the synopsis using better-sqlite3 where compatible.

Implement:

- Proper database schema.
- Database migrations.
- Room metadata.
- Session metadata.
- Participant state.
- Event persistence.
- Version tracking.
- Transactions.
- Appropriate database constraints.
- Conflict resolution.
- Relevant database triggers.
- Recovery after server restart.
- Safe concurrent state mutations.
- Idempotent operations.
- Database cleanup and retention policies.

Implement version-vector-based causality tracking and deterministic last-write-wins resolution for genuinely concurrent, replaceable state updates as required by the synopsis.

Handle:

- Duplicate events.
- Out-of-order events.
- Stale state updates.
- Concurrent modifications.
- Replayed messages.
- Interrupted transactions.
- Reconnection and state recovery.

Use deterministic tie-breaking instead of relying exclusively on untrusted client wall-clock timestamps.

Document the actual consistency model and limitations.

SQLite must not store entire video files or become the centralized media distribution layer.

Recognize that better-sqlite3 runs in a Node.js environment, not directly in ordinary browser JavaScript.

Clearly separate server-side SQLite persistence from browser-side media caching.

Clarify how lightweight signaling and control-state persistence coexist without introducing a centralized media dependency.

Test database integrity, transaction atomicity, conflict resolution and restart recovery.

---

## 16. Feature 11: Watch party functionality

Implement a complete, practical watch party experience.

Include:

- Create and join room interfaces.
- Local video file selection.
- Drag-and-drop file selection.
- Video player.
- Play and pause.
- Seek controls.
- Fullscreen mode.
- Volume controls.
- Playback progress.
- Buffering indicators.
- Participants panel.
- Real-time chat.
- Host permissions.
- Synchronization status.
- Connection recovery indicators.
- Seeding and downloading status.
- Room invitation sharing.
- Clear error messages.
- Room departure and termination.

Support late-joining participants who do not possess the original video.

Correctly handle browser autoplay restrictions and user interaction requirements.

Do not confuse intentional playback pauses with network-induced buffering.

Ensure local volume changes and fullscreen controls do not incorrectly modify global room playback state.

Prioritize functional correctness before adding optional features.

---

## 17. Feature 12: UI/UX design

Design a polished, modern, intuitive and responsive application suitable for a university technical exhibition and real-world users.

The visual experience should resemble a mature consumer-facing video application rather than a generic AI-generated administrative dashboard.

Design principles:

- Minimal visual clutter.
- Clear navigation.
- Consistent typography.
- Accessible contrast.
- Responsive layouts.
- Meaningful loading states.
- Clear empty states.
- Useful error messages.
- Immediate feedback on user actions.
- Consistent design system.
- Keyboard accessibility.
- Minimal unnecessary technical jargon.

Ordinary users should not need to understand WebRTC, RTT, ICE, version vectors or DataChannels to use the application.

Use progressive disclosure.

For example, ordinary users should see understandable statuses such as:

- Connected.
- Connecting to participants.
- Buffering video.
- Sharing video with other viewers.
- Your connection is unstable.
- Playback synchronized.
- Reconnecting.

Detailed technical information should be available through an optional developer or exhibition diagnostics panel.

Do not sacrifice functionality to improve visual appearance.

Every visible button, control, metric and interaction must be functional.

Do not include decorative features that imply functionality that does not exist.

Test the interface using browser automation and visual inspection across multiple screen sizes.

---

## 18. Feature 13: Engineering diagnostics and exhibition mode

Build an optional technical diagnostics dashboard specifically intended to demonstrate the project's innovations to professors, judges and technical reviewers.

Include real measured information such as:

- Connected peers.
- Peer-to-peer connection topology.
- Direct versus TURN-relayed connections.
- Per-peer upload speed.
- Per-peer download speed.
- Verified chunks received.
- Verified chunks seeded.
- Chunk availability across peers.
- File transfer completion.
- Playback buffer duration.
- Estimated network latency.
- Synchronization drift.
- Current playback rate.
- Adaptive compaction window.
- State messages transmitted.
- Actual media bytes transferred through the server.
- Guest-to-guest media transfer.
- Host upload workload.
- Cache utilization.
- Network-health classification.

Provide a peer topology visualization if practical.

Allow developers to observe where video chunks are coming from.

Include benchmarking scenarios comparing:

1. Host-only distribution versus multi-peer swarming.
2. Traditional hard-seek synchronization versus predictive rate-stretching.
3. Fixed-frequency state updates versus adaptive state compaction.

Comparisons must use equivalent test conditions and actual measured results.

Do not generate fake graphs, hardcoded improvements or misleading statistics.

Provide a reproducible exhibition demonstration that proves the project's core innovations.

---

## 19. Security, privacy and reliability

Perform a dedicated security and reliability review.

Address:

- Unauthorized room access.
- Room identifier enumeration.
- Malicious WebSocket messages.
- Unauthorized playback commands.
- Spoofed participant identities.
- Malformed binary messages.
- Malicious chunk metadata.
- Corrupted video chunks.
- Excessively large incoming messages.
- Resource exhaustion.
- Denial-of-service risks.
- Cross-site scripting through chat or display names.
- Unsafe database queries.
- Secret management.
- Origin validation.
- Rate limiting.
- Dependency vulnerabilities.
- Memory leaks.
- Unreleased peer connections.
- Unreleased event listeners.
- Unreleased object URLs.
- Unbounded queues.
- Unbounded database growth.
- Unsafe file-handling behavior.

Validate all untrusted network messages.

Use schema validation for control-plane messages.

Use secure transport and production-appropriate configuration.

Ensure users understand that participating in a P2P session may involve uploading video chunks and exposing network information to other peers.

Provide reasonable storage and upload controls.

Never expose credentials, secrets or private configuration in source control.

---

## 20. Non-functional requirements

Evaluate and improve the following:

- Reliability.
- Maintainability.
- Modularity.
- Performance.
- Network efficiency.
- Memory efficiency.
- Security.
- Usability.
- Accessibility.
- Testability.
- Observability.
- Recoverability.
- Portability.
- Scalability.

Establish measurable performance targets before implementation.

Suggested initial engineering targets, subject to validation:

- Stable playback in a small multi-peer room when sufficient throughput is available.
- Playback beginning before the complete file is downloaded.
- Steady-state synchronization drift with a 95th percentile target of 250 milliseconds or less under defined healthy network conditions.
- No routine hard-seeking for minor synchronization drift.
- Playback rate always remaining between 0.92 and 1.08 during automatic correction.
- Byte-perfect media reconstruction.
- Verified guest-to-guest chunk transfers.
- Bounded memory and DataChannel queues during large-file transfers.
- Zero application signaling-server media bytes during direct P2P sessions.
- Measurable reduction in redundant state traffic during adaptive compaction.
- No uncaught exceptions during supported critical user journeys.
- No unresolved critical or high-severity defects in the final supported scope.

These are targets, not claims of achieved results.

Establish clear test conditions and report actual measured performance.

Do not relax failed performance targets without documenting the reason and obtaining measurable evidence for the revised target.

---

## 21. Comprehensive testing strategy

Build the testing infrastructure early.

Do not postpone testing until the application is complete.

### Unit testing

Test individual algorithms and modules, including:

- Chunk slicing.
- Chunk indexing.
- Hash verification.
- Binary protocol encoding and decoding.
- Chunk availability tracking.
- Peer selection.
- Download scheduling.
- Duplicate prevention.
- Retry logic.
- Buffer management.
- Predictive synchronization calculations.
- Controller bounds.
- Clock estimation.
- RTT smoothing.
- Delta compaction.
- Version-vector comparisons.
- Conflict resolution.
- Message validation.

Use deterministic tests and property-based testing where beneficial.

### Integration testing

Test interactions between:

- Frontend and signaling server.
- Signaling server and database.
- WebRTC connection manager and chunk scheduler.
- Media transfer and local cache.
- Chunk storage and playback engine.
- Synchronization controller and video player.
- Telemetry monitor and compaction engine.
- Room lifecycle and peer cleanup.

### End-to-end testing

Use multiple independent browser contexts or browser instances.

Exercise real user journeys:

- Host creates a room.
- Guest joins.
- Host selects a video.
- Guest receives media progressively.
- Guest starts playback.
- Host pauses and resumes.
- Guest remains synchronized.
- Additional guest joins.
- Existing guest seeds chunks to the new guest.
- Participant seeks.
- Participant disconnects and reconnects.
- Host leaves.
- Room state recovers where technically possible.
- Participants exchange chat messages.
- Room terminates.
- Resources are released.

### Network testing

Test representative conditions such as:

| Scenario | Conditions |
|---|---|
| Healthy connection | Low latency, sufficient bandwidth |
| Moderate connection | Reduced bandwidth, moderate RTT |
| Weak connection | Restricted throughput, high RTT |
| Unstable connection | Variable latency and intermittent packet loss |
| Network interruption | Temporary complete disconnection |
| Heterogeneous swarm | Peers with different upload and download capabilities |

Measure actual observed conditions.

Test rates both above and below the selected video's sustained bitrate.

A correct buffering response is a valid outcome when physical bandwidth is insufficient.

### File testing

Use representative files such as:

- 10 MB.
- 100 MB.
- 500 MB.
- 1 GB.
- 2 GB or larger when the testing environment permits.

Also test:

- Very short videos.
- Long-duration videos.
- Different supported bitrates.
- Unsupported formats.
- Corrupted files.
- Interrupted transfers.
- Seeking before full download.
- Storage exhaustion.

Do not claim large-file support for sizes that have not actually been tested.

### Stress and endurance testing

Test:

- Multiple concurrent peers.
- Sustained video playback.
- Repeated room creation and deletion.
- Rapid joining and leaving.
- Simultaneous chunk requests.
- Repeated seeking.
- Browser refreshes.
- Server restart.
- Long-duration sessions.
- Memory usage over time.

Start with small-room reliability, then progressively increase participant count to determine measured capacity.

### Regression testing

Every discovered bug must produce a regression test whenever practical.

Never delete or weaken a legitimate failing test merely to make the test suite pass.

Never replace real end-to-end tests with mocks and claim equivalent verification.

Use mocks only where they are technically appropriate.

---

## 22. Mandatory failure-mode testing

Actively attempt to break the application.

At minimum, investigate these scenarios:

1. Guest joins before the host selects a video.
2. Multiple guests join simultaneously.
3. Host disconnects during file transfer.
4. A seeding guest disconnects while another guest requests chunks.
5. A peer sends corrupted data.
6. A chunk arrives more than once.
7. Chunks arrive out of order.
8. A requested chunk becomes unavailable.
9. A peer becomes unresponsive.
10. A guest refreshes during playback.
11. Browser storage quota is exceeded.
12. Browser autoplay blocks playback.
13. Host seeks to an undownloaded section.
14. A participant's bandwidth suddenly decreases.
15. Two control events arrive concurrently.
16. A stale synchronization message arrives.
17. Playback drift exceeds the controller's practical recovery capability.
18. A DataChannel buffer grows excessively.
19. Signaling server temporarily becomes unavailable.
20. SQLite transactions fail.
21. A participant sends malformed messages.
22. A large video has unsupported codecs.
23. All remaining peers lack a required chunk.
24. TURN infrastructure is unavailable.
25. Multiple participants request the same urgent chunk.
26. A guest's seeding traffic interferes with their own download.
27. The application runs for an extended period.
28. A participant closes the browser without leaving the room.
29. A user attempts to control playback without permission.
30. A user attempts to join an invalid or terminated room.

For every scenario, define expected behavior, execute the test, capture results and resolve defects.

Do not treat a handled and clearly communicated external failure as an application bug.

---

## 23. Implementation milestones

Follow this development sequence unless a documented technical dependency requires an adjustment.

| Milestone | Deliverable |
|---|---|
| 0 | Existing code audit and synopsis analysis |
| 1 | Requirements specification and acceptance criteria |
| 2 | Architecture, protocol specifications and technical decisions |
| 3 | Project scaffolding, tooling and automated testing infrastructure |
| 4 | Room creation, joining and participant lifecycle |
| 5 | Reliable WebSocket signaling |
| 6 | Real WebRTC peer-to-peer connections |
| 7 | Correct 16 KB binary chunk transfer and verification |
| 8 | Multi-peer chunk discovery and torrent-style seeding |
| 9 | Persistent media caching and large-file handling |
| 10 | Progressive video playback |
| 11 | Playback-aware chunk scheduling and buffering |
| 12 | Synchronized room playback controls |
| 13 | Predictive rate-stretching synchronization |
| 14 | Network telemetry monitoring |
| 15 | Adaptive delta-compaction engine |
| 16 | SQLite transactional persistence and conflict resolution |
| 17 | Weak-network adaptation and fault recovery |
| 18 | Chat and complete watch party user experience |
| 19 | Diagnostics dashboard and benchmarking |
| 20 | Security, reliability and performance hardening |
| 21 | Comprehensive end-to-end and regression testing |
| 22 | Deployment, documentation and final independent audit |

For particularly risky subsystems, build small proof-of-concept experiments before committing to the final architecture.

Specifically validate browser-compatible progressive media playback and real multi-peer seeding early, because they are fundamental feasibility risks.

Do not spend substantial time polishing the interface before proving the underlying streaming and synchronization systems work.

---

## 24. Persistent project documentation and agent memory

Maintain structured project documentation throughout development.

Create and continuously update files such as:

- `AGENTS.md`
- `README.md`
- `docs/REQUIREMENTS.md`
- `docs/ARCHITECTURE.md`
- `docs/IMPLEMENTATION_PLAN.md`
- `docs/REQUIREMENTS_TRACEABILITY.md`
- `docs/PROTOCOL_SPECIFICATION.md`
- `docs/MEDIA_PIPELINE.md`
- `docs/TEST_PLAN.md`
- `docs/TEST_RESULTS.md`
- `docs/BUG_TRACKER.md`
- `docs/SECURITY_REVIEW.md`
- `docs/BENCHMARK_RESULTS.md`
- `docs/DEPLOYMENT.md`
- `docs/KNOWN_LIMITATIONS.md`
- `docs/DEMO_GUIDE.md`
- `docs/PROGRESS.md`
- `docs/adr/`

The AGENTS.md file must define engineering rules, architectural boundaries, coding standards, testing requirements, commands and milestone completion criteria for future coding agents.

The PROGRESS.md file must maintain persistent implementation state, including:

- Current milestone.
- Completed milestones.
- In-progress tasks.
- Remaining tasks.
- Open defects.
- Resolved defects.
- Latest test results.
- Known blockers.
- Important decisions.
- Next actions.

These files must allow another agent or a future context window to resume development without losing architectural understanding.

Do not rely entirely on conversation history.

---

## 25. Version control and code quality

Use Git systematically.

Before making changes, inspect the working tree and preserve existing user changes.

Create logical branches or checkpoints when appropriate.

Make meaningful commits after verified milestones.

Keep unrelated changes separate.

Do not commit broken builds, credentials, unnecessary generated files or temporary debugging artifacts.

Maintain:

- Strict type checking.
- Consistent formatting.
- Linting.
- Clear interfaces.
- Explicit error handling.
- Reusable modules.
- Appropriate dependency management.
- Reproducible installation.
- Automated test commands.
- Continuous integration configuration.

Avoid:

- Huge monolithic source files.
- Unnecessary global state.
- Duplicated business logic.
- Unbounded loops and queues.
- Hidden side effects.
- Arbitrary delays as race-condition fixes.
- Excessive use of `any`.
- Silent exception handling.
- Commenting out broken functionality.
- Disabling type checking to hide errors.
- Hardcoded credentials.
- Placeholder implementations.
- Fake data presented as live data.

Prefer fixing underlying architectural problems over repeatedly applying superficial patches.

---

## 26. Deployment requirements

Deliver a reproducible local development and deployment setup.

Provide:

- Installation instructions.
- Supported runtime versions.
- Environment variable documentation.
- Example environment configuration.
- Development commands.
- Production build commands.
- Automated test commands.
- Database initialization and migration commands.
- Health-check endpoint.
- Logging configuration.
- Docker support where appropriate.
- HTTPS and secure WebSocket configuration.
- STUN and TURN configuration.
- Deployment instructions for a suitable hosting environment.
- Persistent storage requirements for SQLite.
- Troubleshooting guide.

Account for real-world WebRTC behavior across different networks, not merely localhost.

Verify production builds independently of development builds.

Where external infrastructure or credentials are unavailable, configure the necessary integration points, document the requirements and clearly mark external verification as pending.

Do not claim that deployment succeeded unless the application was actually deployed and tested.

Do not deploy publicly, incur costs or perform destructive external operations without appropriate authorization.

---

## 27. Final independent audit

After implementing all milestones, perform a comprehensive audit of the entire application.

Return to the original synopsis and evaluate every stated requirement individually.

Verify whether the system genuinely solves:

- Centralized media bandwidth bottlenecks.
- Excessive host upload workload.
- Full-file pre-download requirements.
- Playback drift.
- Disruptive hard-seeking.
- Network heterogeneity.
- Redundant state-update traffic.
- Concurrent state synchronization.
- Large-file streaming challenges.
- Reliability under peer disconnections.

Audit the codebase for:

- Incomplete features.
- Dead code.
- Mock functionality.
- Hidden architectural weaknesses.
- Race conditions.
- Memory leaks.
- Security vulnerabilities.
- Unhandled errors.
- Incorrect performance claims.
- Inconsistent state.
- Poor user experience.
- Broken interactions.
- Browser compatibility problems.
- Deployment problems.

Run the full automated testing suite.

Run a clean installation and production build where possible.

Run the complete application in multiple browsers or independent browser contexts.

Perform another fix-and-retest cycle for every identified defect.

If possible, delegate this final audit to an agent that did not implement the application.

The objective is to identify failures, not to produce a favorable assessment.

---

## 28. Definition of done

The project is complete only when the following core requirements have been objectively demonstrated:

- Users can create and join real watch party rooms.
- A host can select a locally stored video.
- Guests can progressively play media without possessing the original file.
- Actual binary data is transferred over WebRTC DataChannels.
- Media is logically divided into the required 16 KB blocks.
- Guests can seed verified chunks to other guests.
- Participants can download from multiple available peers.
- Playback begins before full-file download.
- Large-file processing uses bounded memory.
- Supported media formats play correctly.
- Weak connections are handled gracefully.
- Playback remains synchronized under documented conditions.
- Predictive playback rate-stretching is genuinely implemented.
- Automatic correction respects the ±8% rate limit.
- RTT measurements are genuine.
- Adaptive delta compaction operates within 250–3000 ms.
- SQLite transactional state management works.
- Conflict resolution is implemented and tested.
- Chat and playback controls work correctly.
- Reconnection and error recovery function as documented.
- Diagnostics reflect real measurements.
- Mandatory automated tests pass.
- Production build succeeds.
- No unresolved critical or high-severity defects remain in the supported scope.
- Every synopsis requirement is mapped to implementation and verification evidence.

Do not claim the project is literally bug-free.

The engineering objective is to minimize defects through systematic testing, independent review and continuous feedback, while transparently reporting residual risks and unverified scenarios.

---

## 29. Final deliverables

Provide the following deliverables:

1. Complete working source code.
2. Clean and maintainable repository structure.
3. Architecture documentation.
4. System architecture diagrams.
5. P2P protocol specification.
6. Database schema and migrations.
7. Automated unit tests.
8. Integration tests.
9. Multi-peer end-to-end browser tests.
10. Network degradation test suite.
11. Regression tests.
12. Actual test execution results.
13. Actual performance benchmark results.
14. Security audit report.
15. Requirements traceability matrix.
16. Installation and deployment documentation.
17. Known limitations and supported configurations.
18. Technical exhibition demonstration guide.
19. Explanation of the project's innovations.
20. Research-oriented comparison with baseline implementations.
21. Documentation for reusable synchronization and P2P modules, with extraction into reusable packages where practical.

Provide a final summary using the following structure:

| Requirement | Implementation status | Test status | Verification evidence |
|---|---|---|---|

Classify requirements honestly as:

- Implemented and verified.
- Implemented but partially verified.
- Implemented but externally blocked.
- Not implemented.
- Unsupported due to documented technical limitations.

Include exact commands, relevant logs, test artifacts and measured metrics supporting your conclusions.

Do not fabricate academic results, benchmark numbers or research claims.

---

## 30. Autonomous execution rules

Follow these rules throughout the project:

1. Do not stop after providing a roadmap or architectural proposal.
2. Actually create, modify and test the source code using available tools.
3. Do not wait for my approval after every ordinary engineering decision.
4. Make reasonable, reversible engineering decisions independently and document them.
5. Ask for input only when essential information, permissions, credentials or irreversible decisions genuinely require my involvement.
6. Do not claim to have used tools, browsers, models or agents that were not actually available.
7. Do not assume generated code works.
8. Do not confuse successful compilation with correct functionality.
9. Do not confuse mocked tests with real multi-peer verification.
10. Do not hide failures, unresolved defects or incomplete requirements.
11. Do not reduce project scope simply because implementation becomes difficult.
12. Do not prioritize impressive UI over core distributed-system functionality.
13. Do not introduce unnecessary AI/ML components. This project's innovations are distributed systems, networking, media streaming, feedback control and adaptive state synchronization.
14. Do not provide massive unverified code changes.
15. Do not move to dependent milestones while critical foundational functionality is broken.
16. Use actual execution results as feedback for future implementation decisions.
17. Preserve working functionality when implementing new features.
18. Keep project documentation synchronized with reality.
19. If repeated attempts fail, investigate alternative approaches and architectural root causes instead of repeatedly generating similar patches.
20. If context or execution limits prevent completing the project in one session, checkpoint the implementation, record exact progress and leave clear continuation instructions in PROGRESS.md.

Continue autonomously through as many implementation milestones as the environment genuinely permits.

At the completion of each milestone, record:

- What was implemented.
- Files changed.
- Tests executed.
- Tests passed and failed.
- Bugs discovered.
- Bugs fixed.
- Acceptance criteria satisfied.
- Remaining risks.
- Next milestone.

Avoid excessive conversational explanations while working. Prioritize actual engineering execution and concise evidence-based progress reporting.

---

## 31. Begin execution

Begin now.

First, thoroughly analyze the attached synopsis and inspect the existing repository, if available.

Then:

1. Extract every functional and non-functional requirement.
2. Establish the actual current state of the application.
3. Identify the highest-risk technical uncertainties.
4. Create the requirements traceability matrix.
5. Define measurable acceptance criteria.
6. Design the architecture.
7. Create the milestone-based implementation plan.
8. Establish the testing infrastructure.
9. Begin implementing the first milestone.
10. Execute the complete agentic development feedback loop.
11. Continue through subsequent milestones without unnecessary pauses.

Do not return only an explanation of what you intend to build.

Start performing the engineering work.

**The ultimate goal is not to produce an application that looks functional. The goal is to produce a technically sound, independently verifiable, thoroughly tested and genuinely functional decentralized P2P watch party platform that satisfies the attached synopsis.**
