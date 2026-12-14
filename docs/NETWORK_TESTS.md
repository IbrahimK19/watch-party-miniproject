# WebRTC network tests

## Procedure

From `p2p-watch-party`, run `node tests/mp4_fixtures.cjs`, set `MP4_FIXTURES` to its output directory and run `node tests/run_binary.cjs --network`. The runner starts a disposable loopback server and two independent Chrome processes. Each trial creates a fresh browser context for each participant. The host selects the generated 48-second MP4 and starts playback. The guest does not select a file.

The fixture's mean encoded rate is its byte length divided by the host's decoded duration. Instantaneous bitrate varies. Both trials start with a 512 KiB/s host upload cap and wait until the viewer is playing past two seconds. A nominal eight-second measurement window uses actual elapsed time from the guest's monotonic clock. Throughput counts bytes committed after SHA-256 verification, excluding duplicates, headers and retransmissions.

| Trial | Conditions | Acceptance criteria |
| --- | --- | --- |
| Above bitrate | Keep host cap at 512 KiB/s. | Goodput exceeds mean encoded rate. Guest advances by more than five seconds, decoding frames. |
| Below bitrate | Reduce host cap to 128 KiB/s. Drop the first guest piece request after the change. Delay later requests by 25, 240, 80 or 170 ms according to request ordinal modulo four. | Positive goodput below the mean encoded rate. The dropped piece gets requested again. Observed variation in added delay exceeds 50 ms. Host keeps playing. |
| Media outage and recovery | After the low-rate window, discard all outgoing host binary frames for at least four seconds from the first suppressed frame. Restore unmodified guest requests and raise the cap to 2 MiB/s before resuming delivery. | At least one discarded frame. Host advances by more than 2.5 seconds. Within 15 seconds of release the guest receives new verified bytes, has playable data and advances by at least 250 ms. |

Both rooms must show advancing guest playback before completion, stay below 125% of the configured cap over the sample, finish with identical source and receiver SHA-256 and report no unexpected browser errors. A waiting event after playback starts counts as a stall unless paused or seeking. The guest may buffer when goodput is insufficient. The first frame timestamp starts just before host file selection. Bytes at startup are sampled once the viewer has presented at least five frames and advanced past 250 ms.

## Scope

The host uses the runtime upload scheduler. The test wraps `RTCDataChannel.send` on the actual bulk channel to delay requests or suppress messages before they enter the transport. Delivered bytes travel through WebRTC. Signaling and playback controls remain connected. These faults test application timeouts, retry and recovery. They do not measure physical packet loss, congestion control, cross-network NAT traversal, TURN capacity or multi-device clock drift. The added request delay is independent of ICE RTT. The eight-second windows share a start criterion. The two full transfer durations include different interventions and should not be used for a like-for-like throughput comparison.
