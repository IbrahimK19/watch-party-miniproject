/**
 * Decentralized P2P Watch Party Platform
 * Features:
 * - WebSocket Room Signaling & Multi-Guest Room Partitioning
 * - NTP-style Clock Synchronization & Outlier-Filtered Offset Estimation
 * - WebRTC channels for unreliable beacons, reliable control and reliable bulk transfer
 * - BitTorrent-Style Swarm Distribution with Guest-to-Guest Seeding & Rarest-First / Deadline-Aware Scheduling
 * - Predictive Rate-Stretching Controller (Adaptive Media Playout: ±8% smooth drift correction without audio pop)
 * - Live WebRTC ICE Diagnostics (Direct P2P vs TURN Relay detection)
 * - Research Benchmark Telemetry Logging & CSV Export
 */

import { BLOCK_SIZE, HEADER, CHUNK_SIZE, sha256, PAGE, BulkQueue, frames, lengthAt, prepareFile, receiveFrame, validMetadata } from './binary-transfer.js';
import {playerStream, checkMp4} from './player-stream.js';
import {safeRtcError, selectedPath, TrafficMeter, UploadBudget, bufferTarget} from './network-policy.js';
import {renderRoom,trafficCells,bindDrop} from './room-view.js';
import { ChunkStore } from './chunk-store.js';
import { createInviteDialog } from './room-invite.js';
import { SignalingClient } from './signaling-client.js';
import { createIceServersConfig, createPeerRecord, isPeerHealthy } from './peer-manager.js';
import { ChunkScheduler } from './chunk-scheduler.js';
import { RoomClock, SyncController, projectedPosition } from './sync-controller.js';
import { TelemetryStore } from './telemetry.js';
import { escapeHtml, formatBytes, roomErrorMessage } from './ui.js';

(() => {
    // --- Global State & Configuration ---
    const CONFIG = {
        SYNC_BEACON_INTERVAL_MS: 150, // Host broadcast interval
        NTP_INTERVAL_MS: 10000, // NTP sync refresh interval
        MAX_INFLIGHT_PER_PEER: 12,
        REQUEST_TIMEOUT_MS: 3000,
        ICE_SERVERS: createIceServersConfig()
    };

    // --- State Variables ---
    let myId = null;
    let myRoomId = null;
    let isHost = false;
    let hostId = null;
    let membership = null;
    let leavingRoom = null;
    function exitPage() {
        clearTimeout(leavingRoom?.timer);
        forgetMembership();
        chunkStore.clear();
        detachPlayer();
        location.replace(location.pathname);
    }
    try { membership = JSON.parse(sessionStorage.getItem('roomMembership')); }
    catch { sessionStorage.removeItem('roomMembership'); }
    const params = new URLSearchParams(location.search);
    if (params.has('room') && params.get('room').trim().toLowerCase() !== membership?.roomId) membership = null;
    let hostEpoch = 0;
    let hostDeparted = false;
    let independentPlayback = false;
    function authority(id, epoch = hostEpoch) {
        if (epoch < hostEpoch) return;
        const changed = hostId !== id || hostEpoch !== epoch;
        hostId = id;
        if (id) hostDeparted = false;
        hostEpoch = epoch;
        isHost = Boolean(myId && myId === id);
        document.getElementById('end-room').hidden = !isHost;
        elements.hostControls.classList.toggle('hidden', !isHost);
        if (changed) {
            independentPlayback = false;
            resetTimeline();
            if (!isHost && fileMetadata && !video.paused) video.pause();
            if (!id && fileMetadata) showPlayer('Playback paused. Waiting for an authorized host.');
        }
    }
    function forgetMembership() {
        membership = null;
        sessionStorage.removeItem('roomMembership');
    }
    let localDisplayName = '';

    const clock = new RoomClock();
    const localEpoch = () => performance.timeOrigin + performance.now();
    const getSynchronizedGlobalTime = () => localEpoch() + clock.offset;

    // Media & Chunk State
    let hostFile = null; // Host File handle for zero-copy on-demand chunk slicing
    let fileMetadata = null; // { name, size, totalChunks, type }
    let totalChunksExpected = 0;
    const chunkStore = new ChunkStore();
    let urgentChunkRequests = new Set(); // Chunks prioritized by video player range requests

    // Peer Swarm Map: peerId -> PeerRecord
    const swarmPeers = new Map();

    // Research Evaluation & Telemetry Log
    const telemetryStore = new TelemetryStore(5000);
    const chunkScheduler = new ChunkScheduler();
    const syncController = new SyncController();
    let sequence = 0, revision = 0, lastRequest = -Infinity;
    let hardSeekCount = 0, injectedDrift = false;
    let lastSkewMs = 0;
    let currentPlayoutRate = 1.0;
    let syncStateStatus = 'Ready';

    // DOM Elements
    const elements = {
        roomDisplay: document.getElementById('roomDisplay'),
        myIdDisplay: document.getElementById('myIdDisplay'),
        clockOffsetDisplay: document.getElementById('clockOffsetDisplay'),
        rttDisplay: document.getElementById('rttDisplay'),
        videoElement: document.getElementById('localVideo'),
        videoLoader: document.getElementById('videoLoader'),
        loaderText: document.getElementById('loaderText'),
        roomSetupModal: document.getElementById('roomSetupModal'),
        roomIdInput: document.getElementById('roomIdInput'),
        displayNameInput: document.getElementById('displayNameInput'),
        hostBtn: document.getElementById('hostBtn'),
        guestBtn: document.getElementById('guestBtn'),
        hostControls: document.getElementById('hostControls'),
        videoFilePicker: document.getElementById('videoFilePicker'),
        fileInfoText: document.getElementById('fileInfoText'),
        peerTableBody: document.getElementById('peerTableBody'),
        swarmStatsText: document.getElementById('swarmStatsText'),
        chunkCanvas: document.getElementById('chunkCanvas'),
        telemetrySkew: document.getElementById('telemetrySkew'),
        telemetryRate: document.getElementById('telemetryRate'),
        telemetryState: document.getElementById('telemetryState'),
        telemetrySeeks: document.getElementById('telemetrySeeks'),
        exportCsvBtn: document.getElementById('exportCsvBtn'),
        copyRoomBtn: document.getElementById('copyRoomBtn'),
        injectDriftBtn: document.getElementById('injectDriftBtn'),
        chatInput: document.getElementById('chatInput'),
        sendChatBtn: document.getElementById('sendChatBtn'),
        chatMessages: document.getElementById('chatMessages')
    };

    const stream = playerStream(chunkStore, scheduleSwarmTick);
    const video = elements.videoElement;
    const uploadLimit = document.getElementById('uploadLimit');
    const budget = new UploadBudget();
    let uploadTimer, serverSample, targetSeconds=6;
    const seekCounts = {snapshot:0,seek:0,pause:0,drift:0};
    if ('preservesPitch' in video) video.preservesPitch = true;
    video.addEventListener('ratechange', () => {
        if (isHost && video.playbackRate !== 1) video.playbackRate = 1;
    });
    const status = document.getElementById('playerStatus');
    const retryPlayback = document.getElementById('retryPlayback');
    const enablePlayback = document.getElementById('enablePlayback');
    let storageFailure = '';
    let playerFailure = false;
    let startupTimer;
    let stalledAt = 0, stalledPieces = 0, reloads = 0;
    function markStall() {
        if (isHost || fileMetadata?.type !== 'video/mp4' || !video.hasAttribute('src') ||
            stalledAt || video.ended) return;
        stalledAt = performance.now();
        stalledPieces = chunkStore.size;
    }

    // Some browsers leave the element seeking after the worker errors a partial
    // response. Reopen only if verified data has arrived since the stall.
    setInterval(() => {
        if (hostDeparted && !independentPlayback || !stalledAt || isHost || fileMetadata?.type !== 'video/mp4' ||
            !enablePlayback.classList.contains('hidden') || performance.now()-stalledAt < 17000) return;
        if (!video.error && !video.seeking && video.readyState >= 3) {
            stalledAt = 0;
            return;
        }
        if (reloads >= 2 || (chunkStore.size <= stalledPieces && chunkStore.size < totalChunksExpected)) {
            showPlayer('Waiting for a playable range. Check the source or retry.',false,true);
            return;
        }
        reloads++;
        stalledAt = 0;
        retryStream();
    },1000);

    function retryStream() {
        if (!fileMetadata || isHost) return;
        stalledAt = 0;
        resetTimeline();
        handleFileMetadata(fileMetadata);
    }
    function showPlayer(text, loading = false, recoverable = false) {
        if (hostDeparted && !independentPlayback) {
            text = fileMetadata ? 'Host left. Shared playback paused.' : 'Host left. Media metadata unavailable.';
            loading = recoverable = false;
        }
        if (storageFailure) { text = storageFailure; loading = recoverable = false; }
        status.textContent = elements.loaderText.textContent = independentPlayback ? 'Local playback · '+text : text;
        elements.videoLoader.style.display = loading ? 'flex' : 'none';
        retryPlayback.classList.toggle('hidden', !recoverable);
        playerFailure = recoverable;
    }
    if (!window.isSecureContext || !navigator.serviceWorker)
        showPlayer('Progressive playback requires HTTPS or localhost. Open the secure invite.');
    function detachPlayer() {
        stream.clear();
        stalledAt = reloads = 0;
        clearTimeout(startupTimer);
        enablePlayback.classList.add('hidden');
        if (video.hasAttribute('src')) {
            const previous = video.src;
            video.removeAttribute('src');
            video.load();
            if (previous.startsWith('blob:')) URL.revokeObjectURL(previous);
        }
        showPlayer('Loading verified media...', true);
    }

    const inviteDialog = createInviteDialog(document.getElementById('shareDialog'));

    // --- WebSocket Signaling & NTP Setup (with auto-reconnect) ---
    const wsProtocol = window.location.protocol === 'https:' ? 'wss://' : 'ws://';
    let durableState=false, progressSequence=0, lastProgress='';
    const awaitingCommit=new Map();
    function settleCommit(key,confirmed) {
        const pending=awaitingCommit.get(key);
        if (!pending) return;
        awaitingCommit.delete(key);
        clearTimeout(pending.timer);
        pending.confirm?.(confirmed);
    }
    function durable(message,confirm) {
        if (!socket.send({...message,version:1,roomId:myRoomId})) {
            addChatMessage('System','Disconnected. '+message.type+' could not be saved.');
            confirm?.(false);
            return false;
        }
        if (durableState) {
            const key=String(socket.messageNumber);
            const timer=setTimeout(()=>{
                settleCommit(key,false);
                addChatMessage('System','Server did not confirm '+message.type+'. Check the connection.');
            },10000);
            awaitingCommit.set(key,{timer,confirm});
        } else confirm?.(false);
        return true;
    }
    let ntpIntervalId = null;
    const socket = new SignalingClient(`${wsProtocol}${window.location.host}`, {
        onOpen: () => {
            console.log('[Signaling] Connected to room signaling server.');
            clock.reset();
            runNtpSync();
            for (const delay of [200,500,1000,2000]) setTimeout(runNtpSync,delay);
            if (!ntpIntervalId) {
                ntpIntervalId = setInterval(runNtpSync, CONFIG.NTP_INTERVAL_MS);
            }
        },
        onClose: (backoffMs) => {
            serverSample = null;
            for (const key of awaitingCommit.keys()) settleCommit(key,false);
            inviteDialog.disconnected();
            elements.copyRoomBtn.disabled = true;
            if (leavingRoom) return exitPage();
            elements.hostBtn.disabled = elements.guestBtn.disabled = true;
            document.getElementById('roomError').textContent = backoffMs
                ? 'Waiting for the room server to reconnect...'
                : 'Room server unavailable. Reload to try again.';
            authority(null);
            elements.roomDisplay.textContent = backoffMs ? 'Reconnecting...' : 'Disconnected. Reload to rejoin.';
            console.warn(`[Signaling] Disconnected. Reconnecting in ${backoffMs}ms...`);
        },
        onMessage: async (msg) => {
            switch (msg.type) {
                case 'COMMITTED':
                    settleCommit(msg.messageId,true);
                    break;
                case 'PEER_PROGRESS': {
                    const peer=swarmPeers.get(msg.peerId);
                    if (peer && fileMetadata?.mediaId===msg.mediaId) peer.progress=msg;
                    break;
                }
                case 'WELCOME':
                    durableState=msg.durableState===1;
                    lastProgress='';
                    if (msg.protocolVersion !== 1 || !durableState) {
                        elements.hostBtn.disabled = elements.guestBtn.disabled = true;
                        document.getElementById('roomError').textContent =
                            'This room server is incompatible. Restart the project server with npm start, then reload this page.';
                        return;
                    }
                    elements.hostBtn.disabled = elements.guestBtn.disabled = false;
                    document.getElementById('roomError').textContent =
                        roomErrorMessage(sessionStorage.getItem('admissionError') || '');
                    sessionStorage.removeItem('admissionError');
                    if (myId && myId !== msg.clientId) {
                        for (const peerId of swarmPeers.keys()) handlePeerDeparture(peerId);
                    }
                    myId = msg.clientId;
                    if (elements.myIdDisplay) elements.myIdDisplay.innerText = myId;
                    if (membership) socket.send({ type: 'JOIN_ROOM', version: 1, ...membership });
                    break;

                case 'NTP_PONG':
                    serverSample={...msg,at:performance.now()};
                    if (Number.isFinite(serverSample.rttMs))
                        elements.rttDisplay.title = 'WebSocket ping: '+serverSample.rttMs.toFixed(1)+' ms';
                    handleNtpPong(msg);
                    break;

                case 'JOINED_ROOM':
                    myRoomId = msg.roomId;
                    CONFIG.ICE_SERVERS = createIceServersConfig(msg.iceServers);
                    localDisplayName = localDisplayName || membership?.displayName || 'Guest';
                    membership = { roomId: myRoomId, displayName: localDisplayName, resumeToken: msg.resumeToken };
                    sessionStorage.setItem('roomMembership', JSON.stringify(membership));
                    authority(msg.hostId, msg.hostEpoch);
                    elements.roomDisplay.textContent = 'Room: ' + myRoomId + (isHost ? ' (Host)' : ' (Guest)');
                    elements.roomSetupModal.classList.add('hidden');
                    if (!fileMetadata) showPlayer(isHost ? 'Choose a movie to get started' : 'Waiting for the host');
                    elements.loaderText.textContent = isHost ? 'Drop a movie here' : 'Waiting for the host to choose a movie';
                    if (!fileMetadata) elements.videoLoader.style.display='flex';
                    elements.copyRoomBtn.disabled = false;
                    document.getElementById('leaveRoomBtn').disabled = false;
                    break;
                case 'ROOM_ENDED':
                    sessionStorage.setItem('admissionError','Room ended by host.');
                    // falls through
                case 'LEFT_ROOM':
                    exitPage();
                    break;
                case 'INVITE':
                    if (msg.roomId === myRoomId) inviteDialog.receive(msg);
                    break;
                case 'PROTOCOL_ERROR':
                    if (leavingRoom && leavingRoom.id===msg.messageId) {
                        clearTimeout(leavingRoom.timer);
                        leavingRoom=null;
                        document.getElementById('leaveRoomBtn').disabled=false;
                        addChatMessage('System','Could not leave. You are still connected. Retry or close this tab.');
                        pumpUploads();
                        break;
                    }
                    if (awaitingCommit.has(msg.messageId) || msg.code==='PERSISTENCE_FAILED') {
                        settleCommit(msg.messageId,false);
                        addChatMessage('System','State was not saved: '+msg.code);
                    }
                    document.getElementById('roomError').textContent = roomErrorMessage(msg.code);
                    if (['UNKNOWN_ROOM', 'INVALID_RESUME', 'ROOM_FULL'].includes(msg.code) && membership) {
                        sessionStorage.setItem('admissionError', msg.code);
                        forgetMembership();
                        location.reload();
                    }
                    break;
                case 'ROOM_PEERS':
                    authority(msg.hostId, msg.hostEpoch);
                    if (!hostId) elements.roomDisplay.textContent = 'Room: ' + myRoomId + ' (No active host)';
                    hostDeparted = !hostId;
                    handleRoomPeers(msg.peers);
                    if (hostDeparted) {
                        clearTimeout(startupTimer);
                        stalledAt = 0;
                        showPlayer('Host left. Shared playback paused.');
                        updateDownloadProgressUI();
                    }
                    break;

                case 'SIGNAL':
                    enqueueSignal(msg.from, msg.payload);
                    break;

                case 'PEER_LEFT':
                    handlePeerDeparture(msg.peerId);
                    break;

                case 'HOST_CHANGED':
                    authority(msg.newHostId, msg.hostEpoch);
                    if (isHost) {
                        isHost = true;
                        if (elements.hostControls) elements.hostControls.classList.remove('hidden');
                        if (elements.roomDisplay) elements.roomDisplay.innerText = `Room: ${myRoomId} (Host - Promoted)`;
                        addChatMessage('System', 'You are now the authoritative room host.');
                    }
                    break;

                case 'ROOM_CHAT':
                    addChatMessage(msg.sender, msg.text);
                    break;
            }
        }
    });
    socket.connect();

    // This is a diagnostic only. Never use reported counts as piece ownership.
    setInterval(()=>{
        if (!durableState || !fileMetadata || !hostId || socket.readyState!==WebSocket.OPEN) return;
        const bufferedMs=Math.min(86400000,Math.round(bufferedSeconds()*1000));
        const key=[fileMetadata.mediaId,chunkStore.size,bufferedMs].join('/');
        if (lastProgress===key) return;
        if (socket.send({type:'PEER_PROGRESS',version:1,roomId:myRoomId,mediaId:fileMetadata.mediaId,
            sequence:++progressSequence,chunks:chunkStore.size,bufferedMs})) lastProgress=key;
    },100);

    function runNtpSync() {
        if (socket.readyState === WebSocket.OPEN) socket.send(clock.ping(localEpoch()));
    }

    function handleNtpPong(msg) {
        // Legacy servers stamp the reply once. Treat processing as zero until restart.
        if (msg.t3 === undefined) msg = {...msg,t3:msg.t2};
        if (!clock.pong(msg,localEpoch())) return;
        elements.clockOffsetDisplay.textContent = Math.round(clock.offset) + ' ms';
        elements.rttDisplay.textContent = Math.round(clock.rtt) + ' ms';
    }

    // --- WebRTC Peer Connection Management ---
    function handleRoomPeers(peerList) {
        // Find newly joined peers and initiate connection if our ID is lower (polite peer pattern / tie-breaker)
        for (const peer of peerList) {
            if (peer.id === myId) continue;

            let peerRecord = swarmPeers.get(peer.id);
            if (!peerRecord || peerRecord.pc.signalingState === 'closed' || peerRecord.pc.connectionState === 'failed') {
                if (peerRecord) {
                    clearTimeout(peerRecord.negotiationTimer);
                    peerRecord.disposeBulk?.();
                    try { peerRecord.pc.close(); } catch (error) { console.warn('Peer cleanup failed',safeRtcError(error)); }
                }
                // To avoid glare, tie-breaker: the peer with smaller ID initiates
                const isInitiator = myId < peer.id;
                createPeerConnection(peer.id, peer.role, peer.displayName, isInitiator);
            } else {
                peerRecord.role = peer.role;
                peerRecord.displayName = peer.displayName;
            }
        }

        // Clean up departed peers
        const currentPeerIds = new Set(peerList.map(p => p.id));
        for (const [existingId] of swarmPeers) {
            if (!currentPeerIds.has(existingId)) {
                handlePeerDeparture(existingId);
            }
        }

        updatePeerDiagnosticsTable();
    }

    function createPeerConnection(peerId, role, displayName, isInitiator) {
        const pc = new RTCPeerConnection(CONFIG.ICE_SERVERS);
        const peerRecord = createPeerRecord(peerId, role, displayName);
        peerRecord.pc = pc;
        peerRecord.meter = new TrafficMeter(performance.now());

        swarmPeers.set(peerId, peerRecord);
        peerRecord.negotiationTimer = setTimeout(() => {
            if (swarmPeers.get(peerId) !== peerRecord || peerRecord.ready) return;
            peerRecord.bulkChannel?.close();
            schedulePeerReconnect(peerId);
        }, 12000);

        // Trickle ICE Candidates
        pc.onicecandidate = (event) => {
            if (swarmPeers.get(peerId) === peerRecord && event.candidate && socket.readyState === WebSocket.OPEN) {
                socket.send(JSON.stringify({
                    type: 'SIGNAL', version: 1, roomId: myRoomId, target: peerId,
                    payload: { ice: event.candidate }
                }));
            }
        };

        pc.oniceconnectionstatechange = () => {
            console.log(`[ICE] ${peerId} connection state:`, pc.iceConnectionState);
            if (swarmPeers.get(peerId) !== peerRecord) return;
            if (pc.iceConnectionState === 'disconnected') {
                peerRecord.connectionType = 'Reconnecting';
                updatePeerDiagnosticsTable();
                if (!peerRecord.disconnectTimer) {
                    peerRecord.disconnectTimer = setTimeout(() => {
                        peerRecord.disconnectTimer = null;
                        if (swarmPeers.get(peerId) === peerRecord &&
                            (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'failed')) {
                            schedulePeerReconnect(peerId);
                        }
                    }, 4000);
                }
            } else if (pc.iceConnectionState === 'failed') {
                peerRecord.connectionType = 'Reconnecting';
                updatePeerDiagnosticsTable();
                schedulePeerReconnect(peerId);
            } else if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
                if (peerRecord.disconnectTimer) {
                    clearTimeout(peerRecord.disconnectTimer);
                    peerRecord.disconnectTimer = null;
                }
                if (peerRecord.ready && peerRecord.reconnectTimer) {
                    clearTimeout(peerRecord.reconnectTimer);
                    peerRecord.reconnectTimer = null;
                }
                detectConnectionType(peerRecord);
            }
        };

        pc.onconnectionstatechange = () => {
            if (swarmPeers.get(peerId) !== peerRecord) return;
            if (pc.connectionState === 'failed') {
                peerRecord.connectionType = 'Reconnecting';
                updatePeerDiagnosticsTable();
                schedulePeerReconnect(peerId);
            }
        };

        if (isInitiator) {
            // Channel 1: High-priority, low-latency unordered channel for real-time playout sync
            const syncChannel = pc.createDataChannel('sync-stream', {
                ordered: false,
                maxRetransmits: 0 // UDP-style
            });
            setupSyncChannel(peerRecord, syncChannel);
            setupControl(peerRecord, pc.createDataChannel('control-stream', {
                ordered:true, protocol:'playback-v1'
            }));

            // Channel 2: Reliable ordered channel for file chunks & torrent metadata
            const bulkChannel = pc.createDataChannel('bulk-stream', {
                ordered: true
            });
            bulkChannel.binaryType = 'arraybuffer';
            setupBulkChannel(peerRecord, bulkChannel);

            pc.onnegotiationneeded = async () => {
                try {
                    await pc.setLocalDescription(await pc.createOffer());
                    if (socket.readyState === WebSocket.OPEN && swarmPeers.get(peerId) === peerRecord) {
                        socket.send(JSON.stringify({ type: 'SIGNAL', version: 1, roomId: myRoomId, target: peerId, payload: { offer: pc.localDescription } }));
                    }
                } catch (error) {
                    if (pc.signalingState !== 'closed') console.error('[Offer Error]',safeRtcError(error));
                }
            };
        } else {
            pc.ondatachannel = (event) => {
                const channel = event.channel;
                if (swarmPeers.get(peerId) !== peerRecord) return channel.close();
                if (channel.label === 'sync-stream') {
                    setupSyncChannel(peerRecord, channel);
                } else if (channel.label === 'control-stream') {
                    setupControl(peerRecord,channel);
                } else if (channel.label === 'bulk-stream') {
                    channel.binaryType = 'arraybuffer';
                    setupBulkChannel(peerRecord, channel);
                } else channel.close();
            };
        }

        return peerRecord;
    }

    function schedulePeerReconnect(peerId) {
        const peerRecord = swarmPeers.get(peerId);
        if (!peerRecord || peerRecord.reconnectTimer) return;
        const restart = peerRecord.ready && peerRecord.pc.signalingState === 'stable' &&
            ['failed','disconnected'].includes(peerRecord.pc.iceConnectionState);
        if (restart) {
            if (myId < peerId) peerRecord.pc.restartIce();
            else socket.send({type:'SIGNAL',version:1,roomId:myRoomId,target:peerId,payload:{restartIce:true}});
        }
        peerRecord.reconnectTimer = setTimeout(() => {
            peerRecord.reconnectTimer = null;
            const current = swarmPeers.get(peerId);
            if (current !== peerRecord) return;
            const isHealthy = current.ready && isPeerHealthy(current) && current.control?.readyState === 'open';
            if (isHealthy) return;
            rebuildPeerConnection(peerId);
        }, restart ? 4500 : 2000);
    }

    function rebuildPeerConnection(peerId) {
        const oldRecord = swarmPeers.get(peerId);
        if (!oldRecord) return;
        if ((oldRecord.rebuilds || 0) >= 3) {
            oldRecord.connectionType = 'Transfer unavailable. Rejoin to retry.';
            updatePeerDiagnosticsTable();
            return;
        }
        const { role, displayName, bytesSent, bytesReceived, chunksSeeded } = oldRecord;

        for (const [chunkIndex] of oldRecord.inflight) {
            if (fileMetadata?.type !== 'video/mp4' && !chunkStore.has(chunkIndex)) urgentChunkRequests.add(chunkIndex);
        }
        clearTimeout(oldRecord.negotiationTimer);
        oldRecord.disposeBulk?.();
        if (oldRecord.disconnectTimer) clearTimeout(oldRecord.disconnectTimer);
        if (oldRecord.reconnectTimer) clearTimeout(oldRecord.reconnectTimer);
        try {
            if (oldRecord.syncChannel) oldRecord.syncChannel.close();
            if (oldRecord.bulkChannel) oldRecord.bulkChannel.close();
            oldRecord.pc.close();
        } catch (error) { console.warn('Peer cleanup failed',safeRtcError(error)); }

        const isInitiator = myId < peerId;
        const freshRecord = createPeerConnection(peerId, role, displayName, isInitiator);
        freshRecord.rebuilds = (oldRecord.rebuilds || 0) + 1;
        freshRecord.bytesSent = bytesSent;
        freshRecord.bytesReceived = bytesReceived;
        freshRecord.chunksSeeded = chunksSeeded;

        freshRecord.connectionType = 'Reconnecting';
        updatePeerDiagnosticsTable();

        if (!isInitiator && socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: 'SIGNAL', version: 1, roomId: myRoomId, target: peerId, payload: { reconnect: true } }));
        }
    }

    function enqueueSignal(id, payload) {
        const peer = swarmPeers.get(id);
        if (!peer) return;
        peer.signals = (peer.signals || Promise.resolve())
            .then(() => swarmPeers.get(id) === peer && handleSignal(id, payload))
            .catch(error => {
                console.warn('[Negotiation]',safeRtcError(error));
                if (swarmPeers.get(id) === peer) schedulePeerReconnect(id);
            });
    }

    async function handleSignal(fromPeerId, payload) {
        const peerRecord = swarmPeers.get(fromPeerId);
        if (!peerRecord) return;

        if (payload.reconnect) {
            if (myId < fromPeerId) {
                rebuildPeerConnection(fromPeerId);
            }
            return;
        }

        const pc = peerRecord.pc;
        if (payload.restartIce) {
            if (myId < fromPeerId && pc.signalingState !== 'closed') pc.restartIce();
            return;
        }
        if (payload.offer) {
            // Handle glare safely: if we are polite (myId > fromPeerId), rollback; otherwise ignore colliding offer
            if (pc.signalingState !== 'stable') {
                if (myId < fromPeerId) return;
                await pc.setLocalDescription({ type: 'rollback' });
            }
            await pc.setRemoteDescription(new RTCSessionDescription(payload.offer));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            if (socket && socket.readyState === WebSocket.OPEN) {
                socket.send(JSON.stringify({ type: 'SIGNAL', version: 1, roomId: myRoomId, target: fromPeerId, payload: { answer: pc.localDescription } }));
            }
        } else if (payload.answer) {
            if (pc.signalingState === 'have-local-offer') {
                await pc.setRemoteDescription(new RTCSessionDescription(payload.answer));
            }
        } else if (payload.ice) {
            if (!pc.remoteDescription) {
                if (peerRecord.pendingCandidates.length < 128) peerRecord.pendingCandidates.push(payload.ice);
                return;
            }
            try {
                await pc.addIceCandidate(new RTCIceCandidate(payload.ice));
            } catch (e) {
                console.warn('[ICE Candidate Add Warning]',safeRtcError(e));
            }
        }
        if (pc.remoteDescription) {
            for (const candidate of peerRecord.pendingCandidates.splice(0)) {
                try {
                    await pc.addIceCandidate(candidate);
                } catch (e) {
                    console.warn('[Queued ICE Candidate Warning]',safeRtcError(e));
                }
            }
        }
    }

    function handlePeerDeparture(peerId) {
        const peerRecord = swarmPeers.get(peerId);
        if (!peerRecord) return;

        // Reassign any pending inflight chunks requested from this departed peer
        for (const [chunkIndex] of peerRecord.inflight) {
            if (fileMetadata?.type !== 'video/mp4' && !chunkStore.has(chunkIndex)) {
                urgentChunkRequests.add(chunkIndex);
            }
        }

        peerRecord.disposeBulk?.();
        clearTimeout(peerRecord.negotiationTimer);
        clearTimeout(peerRecord.reconnectTimer);
        clearTimeout(peerRecord.disconnectTimer);
        try {
            if (peerRecord.syncChannel) peerRecord.syncChannel.close();
            if (peerRecord.bulkChannel) peerRecord.bulkChannel.close();
            peerRecord.pc.close();
        } catch (error) { console.warn('Peer cleanup failed',safeRtcError(error)); }

        swarmPeers.delete(peerId);
        updatePeerDiagnosticsTable();
        triggerSwarmScheduler();
    }

    // Inspect WebRTC Stats to determine Direct (Host/Server Reflexive) vs Relayed (TURN)
    async function detectConnectionType(peerRecord) {
        try {
            const {path,rttMs} = selectedPath(await peerRecord.pc.getStats());
            peerRecord.connectionType = path;
            peerRecord.rttMs = rttMs;
        } catch (error) {
            peerRecord.connectionType = 'Unknown';
            peerRecord.rttMs = null;
            console.warn('ICE statistics unavailable',safeRtcError(error));
        }
        updatePeerDiagnosticsTable();
    }

    function setupSyncChannel(peer, channel) {
        peer.syncChannel = channel;
        channel.onopen = updatePeerDiagnosticsTable;
        channel.onmessage = event => receiveTimeline(peer,event.data,false);
    }

    function setupControl(peer, channel) {
        if (channel.protocol !== 'playback-v1' || !channel.ordered ||
            channel.maxRetransmits !== null || channel.maxPacketLifeTime !== null) return channel.close();
        peer.control = channel;
        const open = () => {
            if (isHost) sendTimeline('snapshot', peer);
            else if (hostId === peer.peerId) requestSnapshot();
        };
        channel.onopen = open;
        channel.onmessage = event => receiveTimeline(peer,event.data,true);
        channel.onclose = () => {
            if (swarmPeers.get(peer.peerId) !== peer || peer.control !== channel) return;
            if (peer.peerId === hostId) {
                resetTimeline();
                if (fileMetadata) video.pause();
            }
            if (isHost || peer.peerId === hostId) {
                schedulePeerReconnect(peer.peerId);
            }
        };
        if (channel.readyState === 'open') open();
    }

    // --- Channel 2: Bulk Torrent & Chunk Channel with Backpressure ---
    let hashes = [];
    let selection;
    let requestNumber = 0;
    const pendingPieces = new Set();
    let announceTimer;
    function stopDownload(error) {
        console.warn('Storage failure', error.name, error.cause?.name, error.cause?.message);
        storageFailure = error.message || 'Unable to store video. Free disk space and rejoin.';
        clearTimeout(startupTimer);
        for (const peer of swarmPeers.values()) peer.inflight.clear();
        showPlayer(storageFailure);
    }

    function resetTransfer(meta, manifest, file = null) {
        storageFailure = '';
        detachPlayer();
        if (meta.type === 'application/octet-stream') showPlayer('Binary transfer only');
        fileMetadata = meta;
        injectedDrift=false;
        telemetryStore.entries.length=0;
        hardSeekCount = 0;
        for (const key of Object.keys(seekCounts)) seekCounts[key]=0;
        resetTimeline();
        hostFile = file;
        hashes = manifest;
        totalChunksExpected = meta.totalChunks;
        if (file) chunkStore.clear();
        else chunkStore.configure(meta);
        urgentChunkRequests.clear();
        retries.clear();
        pendingPieces.clear();
        if (!file) {
            chunkScheduler.buildUrgentRange(0, Math.min(11, meta.totalChunks - 1), chunkStore, urgentChunkRequests);
            if (meta.movie) {
                const {offset, size} = meta.movie;
                chunkScheduler.buildUrgentRange(Math.floor(offset / CHUNK_SIZE),
                    Math.floor((offset + size - 1) / CHUNK_SIZE), chunkStore, urgentChunkRequests);
            }
        }
        for (const p of swarmPeers.values()) {
            p.inflight.clear();
            p.hasChunks.clear();
            p.serving.clear();
            p.outgoing.clear();
            p.slowUntil = p.responseMs = 0;
            p.seen.clear();
            p.windowSize = 3;
        }
    }

    function setupBulkChannel(peer, channel) {
        if (peer.bulkChannel || !channel.ordered || channel.maxRetransmits !== null ||
            channel.maxPacketLifeTime !== null) return channel.close();
        peer.bulkChannel = channel;
        channel.binaryType = 'arraybuffer';
        const current = () => swarmPeers.get(peer.peerId) === peer && !peer.disposed;
        function fail(error) {
            console.warn('[Bulk]',safeRtcError(error));
            channel.close();
            close();
        }

        peer.disposeBulk = () => {
            peer.disposed = true;
            clearTimeout(peer.negotiationTimer);
            channel.removeEventListener('bufferedamountlow', pumpUploads);
            peer.queue?.close();
            peer.inflight.clear();
            peer.serving.clear();
            peer.outgoing.clear();
            peer.seen.clear();
            peer.ready = false;
        };
        function close() {
            if (!current()) return;
            if (fileMetadata?.type !== 'video/mp4')
                for (const index of peer.inflight.keys()) urgentChunkRequests.add(index);
            peer.disposeBulk();
            peer.hasChunks.clear();
            peer.connectionType = 'Reconnecting';
            updatePeerDiagnosticsTable();
            scheduleSwarmTick();
            schedulePeerReconnect(peer.peerId);
        }
        channel.onclose = close;
        channel.onerror = fail;
        function open() {
            if (!current() || peer.queue) return;
            peer.queue = new BulkQueue(channel, Math.min(BLOCK_SIZE + HEADER, peer.pc.sctp?.maxMessageSize || Infinity), fail);
            channel.addEventListener('bufferedamountlow', pumpUploads);
            if (peer.queue.limit < 16384 || !peer.queue.send({type:'BULK_HELLO', version:1,
                blockSize:BLOCK_SIZE, chunkSize:CHUNK_SIZE, roomId:myRoomId, limit:peer.queue.limit})) fail('Unsupported bulk transport');
        }
        channel.onopen = open;
        if (channel.readyState === 'open') open();
        channel.onmessage = async ({data}) => {
            if (!current()) return;
            try {
                if (typeof data !== 'string') {
                    if (!peer.ready) return;
                    const media = fileMetadata;
                    const result = await receiveFrame(media, hashes, peer.inflight, data);
                    if (!result || !current() || media !== fileMetadata) return;
                    const {index, buffer} = result;
                    if (!buffer) {
                        if (durableState) durable({type:'CHUNK_INTEGRITY',mediaId:media.mediaId,index});
                        retry(peer, index);
                        scheduleSwarmTick();
                        return;
                    }
                    if (chunkStore.has(index)) return;
                    const request = peer.inflight.get(index);
                    if (!request) return;
                    const elapsed = performance.now()-request.sent;
                    peer.meter.observeResponse(elapsed);
                    peer.responseMs = peer.responseMs ? 0.8*peer.responseMs+0.2*elapsed : elapsed;
                    try {
                        if (storageFailure || !await chunkStore.put(index, buffer) || media !== fileMetadata) return;
                    } catch (error) {
                        if (media === fileMetadata) stopDownload(error);
                        return;
                    }
                    stream.available(index);
                    if (index === 0 && fileMetadata.type === 'video/mp4')
                        handleFileMetadata(fileMetadata);
                    peer.bytesReceived += buffer.byteLength;
                    peer.windowSize = Math.min(CONFIG.MAX_INFLIGHT_PER_PEER, peer.windowSize + 1 / peer.windowSize);
                    retries.delete(index);
                    for (const source of swarmPeers.values()) source.inflight.delete(index);
                    urgentChunkRequests.delete(index);
                    broadcastPieceToSwarm(index);
                    updateDownloadProgressUI();
                    scheduleCanvasRender();
                    scheduleSwarmTick();
                    return;
                }
                if (data.length > 16384) return;
                const msg = JSON.parse(data);
                if (!msg || typeof msg !== 'object') return;
                if (!peer.ready) {
                    if (msg.type !== 'BULK_HELLO' || msg.version !== 1 || msg.roomId !== myRoomId ||
                        msg.blockSize !== BLOCK_SIZE || msg.chunkSize !== CHUNK_SIZE || !Number.isSafeInteger(msg.limit) || msg.limit < 16384)
                        return fail('Incompatible bulk protocol');
                    peer.queue.limit = Math.min(peer.queue.limit, msg.limit);
                    clearTimeout(peer.negotiationTimer);
                    peer.ready = true;
                    peer.rebuilds = 0;
                    announce(peer);
                    updatePeerDiagnosticsTable();
                    scheduleSwarmTick();
                    return;
                }
                if (msg.type === 'METADATA') {
                    if (peer.peerId !== hostId || !validMetadata(msg.metadata) ||
                        fileMetadata?.mediaId === msg.metadata.mediaId) return;
                    resetTransfer(msg.metadata, []);
                    // Recover inventory sent before the new guest knew this media ID.
                    for (const other of swarmPeers.values()) {
                        if (other.ready && other !== peer)
                            other.queue.send({type:'GET_HAVE', mediaId:fileMetadata.mediaId});
                    }
                    updateDownloadProgressUI();
                    if (fileMetadata.type !== 'application/octet-stream')
                        handleFileMetadata(fileMetadata);
                    return;
                }
                if (!fileMetadata || msg.mediaId !== fileMetadata.mediaId) return;
                if (msg.type === 'GET_HAVE' && !isHost) {
                    if (peer.inventoryMedia !== fileMetadata.mediaId) {
                        peer.inventoryMedia = fileMetadata.mediaId;
                        announce(peer);
                    }
                    return;
                }
                if (msg.type === 'HASHES') {
                    const {start, values} = msg;
                    if (peer.peerId !== hostId || !lengthAt(fileMetadata, start) || start % PAGE ||
                        !Array.isArray(values) || values.length !== Math.min(PAGE, totalChunksExpected - start) ||
                        !values.every(h => typeof h === 'string' && /^[0-9a-f]{64}$/.test(h))) return;
                    if (hashes[start] && values.some((h,i) => hashes[start+i] !== h)) return;
                    values.forEach((h,i) => {
                        hashes[start+i] = h;
                        peer.hasChunks.add(start+i);
                    });
                } else if (msg.type === 'HAVE_CHUNKS') {
                    if (!Array.isArray(msg.chunks) || msg.chunks.length > 512 ||
                        !msg.chunks.every(i => lengthAt(fileMetadata, i))) return;
                    for (const i of msg.chunks) peer.hasChunks.add(i);
                } else if (lengthAt(fileMetadata, msg.index)) {
                    if (msg.type === 'REQUEST_CHUNK') return queueResponse(peer, msg);
                    if (msg.type === 'NO_PIECE') {
                        const pending=peer.inflight.get(msg.index);
                        if (!pending || pending.requestId!==msg.requestId || pending.verifying) return;
                        peer.hasChunks.delete(msg.index);
                        retry(peer,msg.index);
                        scheduleSwarmTick();
                        return;
                    }
                    if (msg.type === 'CANCEL_CHUNK') {
                        if (peer.outgoing.get(msg.index)?.requestId === msg.requestId)
                            peer.outgoing.delete(msg.index);
                        return;
                    }
                    if (msg.type !== 'HAVE_PIECE') return;
                    peer.hasChunks.add(msg.index);
                } else return;
                scheduleCanvasRender();
                scheduleSwarmTick();
            } catch (error) {
                console.warn('[Bulk receive]',safeRtcError(error));
            }
        };
    }

    function announce(peer) {
        if (!peer.ready || !fileMetadata) return;
        const {mediaId} = fileMetadata;
        function send(message) {
            if (!peer.queue.send(message)) throw Error('Bulk announcement queue full');
        }
        try {
            if (isHost && hostFile) {
                send({type:'METADATA', metadata:fileMetadata});
                // Pump one page at a time. Never enqueue the whole manifest behind media.
                let start = 0;
                const next = () => {
                    if (!peer.ready || fileMetadata?.mediaId !== mediaId || start >= hashes.length) return;
                    const page = JSON.stringify({type:'HASHES', mediaId, start, values:hashes.slice(start, start + PAGE)});
                    start += PAGE;
                    if (!peer.queue.enqueue([page], () => queueMicrotask(next))) peer.bulkChannel.close();
                };
                next();
            } else {
                const owned = chunkStore.indices();
                for (let i = 0; i < owned.length; i += 512)
                    send({type:'HAVE_CHUNKS', mediaId, chunks:owned.slice(i, i + 512)});
            }
        } catch (error) {
            console.warn('Bulk announcement failed',safeRtcError(error));
            peer.bulkChannel.close();
        }
    }

    // One bounded queue per receiver. Give each ready receiver one read per
    // round; a congested channel cannot monopolize disk reads or block others.
    let reading = 0, lastReceiver = null;
    function pumpUploads() {
        if (leavingRoom) return;
        const peers = [...swarmPeers.values()];
        while (reading < 4) {
            const start = peers.findIndex(p=>p.peerId===lastReceiver)+1;
            let peer;
            for (let i=0;i<peers.length;i++) {
                const next = peers[(start+i)%peers.length];
                if (next.ready && next.outgoing.size && next.serving.size < 3 &&
                    next.bulkChannel.bufferedAmount < 512*1024 && next.queue.bytes < 256*1024) {
                    peer = next;
                    break;
                }
            }
            if (!peer) return;
            const requests = [...peer.outgoing.values()];
            const msg = requests.find(m=>m.priority) || requests[0];
            const starved = !isHost && !video.paused && bufferedSeconds()<2 && chunkStore.size<totalChunksExpected;
            const wait = budget.reserve(performance.now(),lengthAt(fileMetadata,msg.index),Number(uploadLimit.value),starved);
            if (wait>0) {
                if (!uploadTimer) uploadTimer = setTimeout(()=>{ uploadTimer=null; pumpUploads(); },wait);
                return;
            }
            peer.outgoing.delete(msg.index);
            lastReceiver = peer.peerId;
            reading++;
            serveChunkRequest(peer,msg).catch(error=>console.warn('Chunk read failed',safeRtcError(error)))
                .finally(()=>{ reading--; pumpUploads(); });
        }
    }

    function queueResponse(peer, msg) {
        const {index, requestId} = msg;
        if (!Number.isInteger(requestId) || requestId <= 0 || requestId > 0xffffffff ||
            peer.seen.has(requestId) || peer.serving.has(index) ||
            (!peer.outgoing.has(index) && peer.outgoing.size >= CONFIG.MAX_INFLIGHT_PER_PEER)) return;
        peer.seen.add(requestId);
        if (peer.seen.size > 256) peer.seen.delete(peer.seen.values().next().value);
        if (!chunkStore.has(index)) {
            peer.queue.send({type:'NO_PIECE',mediaId:msg.mediaId,index,requestId});
            return;
        }
        peer.outgoing.set(index,{index,requestId,mediaId:msg.mediaId,priority:msg.priority===true});
        pumpUploads();
    }

    async function serveChunkRequest(peer, msg) {
        const {index} = msg;
        peer.serving.add(index);
        const meta = fileMetadata;
        let queued = false;
        try {
            const start = index * CHUNK_SIZE;
            const chunk = hostFile ? await hostFile.slice(start, start + CHUNK_SIZE).arrayBuffer()
                : await chunkStore.read(index);
            if (meta !== fileMetadata || !peer.ready || !chunk || chunk.byteLength !== lengthAt(meta,index)) return;
            queued = peer.queue.enqueue(frames(msg, chunk, peer.queue.limit), () => {
                if (meta !== fileMetadata) return;
                peer.serving.delete(index);
                peer.bytesSent += chunk.byteLength;
                peer.chunksSeeded++;
                updatePeerDiagnosticsTable();
            });
        } finally {
            if (!queued && meta === fileMetadata) {
                peer.serving.delete(index);
                if (!chunkStore.has(index) && peer.ready)
                    peer.queue.send({type:'NO_PIECE',mediaId:msg.mediaId,index,requestId:msg.requestId});
            }
        }
    }

    function broadcastPieceToSwarm(index) {
        pendingPieces.add(index);
        if (announceTimer) return;
        announceTimer = setTimeout(() => {
            announceTimer = null;
            const pieces = [...pendingPieces];
            pendingPieces.clear();
            for (const peer of swarmPeers.values()) {
                if (!peer.ready) continue;
                for (let i = 0; i < pieces.length; i += 512) {
                    if (!peer.queue.send({type:'HAVE_CHUNKS', mediaId:fileMetadata.mediaId,
                        chunks:pieces.slice(i, i + 512)})) {
                        peer.bulkChannel.close();
                        break;
                    }
                }
            }
        }, 25);
    }

    function retry(peer, index) {
        const request = peer.inflight.get(index);
        if (peer.ready && request)
            peer.queue.send({type:'CANCEL_CHUNK',mediaId:fileMetadata.mediaId,index,requestId:request.requestId});
        peer.inflight.delete(index);
        peer.windowSize = Math.max(1, Math.floor(peer.windowSize / 2));
        peer.slowUntil = performance.now()+3000;
        const previous = retries.get(index);
        const count = Math.min(5, (previous?.count || 0) + 1);
        const tried = previous?.tried || new Set();
        if (tried.size >= 8) tried.clear();
        tried.add(peer.peerId);
        retries.set(index, {tried, count, delay:Math.min(15000, CONFIG.REQUEST_TIMEOUT_MS * (count + 1)),
            resumeAt:performance.now() + (count >= 5 ? 5000 : 0)});
        if (fileMetadata.type !== 'video/mp4') urgentChunkRequests.add(index);
        updateDownloadProgressUI();
    }

    // --- BitTorrent Swarm Scheduler (Urgent Deadline + Rarest-First) ---
    const retries = new Map();
    let swarmTickScheduled = false;
    // Refill on channel progress even when a background tab's timers are throttled.
    const refill = new MessageChannel();
    refill.port1.onmessage = () => {
        swarmTickScheduled = false;
        triggerSwarmScheduler();
    };
    function scheduleSwarmTick() {
        if (swarmTickScheduled) return;
        swarmTickScheduled = true;
        refill.port2.postMessage(null);
    }

    setInterval(triggerSwarmScheduler, 500);
    function triggerSwarmScheduler() {
        if (hostDeparted) updateDownloadProgressUI();
        if (storageFailure || !totalChunksExpected || chunkStore.size >= totalChunksExpected) return;

        const now = performance.now();

        // 1. Timeout Check: Check for stale inflight requests and re-queue them
        for (const [, peer] of swarmPeers) {
            for (const [index, req] of peer.inflight) {
                if (!req.verifying && now >= req.deadline) retry(peer, index);
            }
        }

        // One receive budget across the mesh. Slow sources shrink their own window.
        const sources = [...swarmPeers.values()].filter(p => p.ready && p.bulkChannel.readyState === 'open');
        const wanted = stream.wanted();
        const movie = fileMetadata.type === 'video/mp4';
        // A blocked player read need not wait for the background timeout.
        // Only abandon an unstarted request once, with a free alternate.
        if (movie) for (const index of wanted) {
            const owner = sources.find(p=>p.inflight.has(index));
            const req = owner?.inflight.get(index);
            if (!req || req.offset || retries.has(index) ||
                now-req.sent < Math.max(750,2*(owner.responseMs || 0))) continue;
            if (sources.some(p=>p!==owner && p.hasChunks.has(index) && !(p.slowUntil>now) &&
                p.inflight.size < Math.floor(p.windowSize))) retry(owner,index);
        }
        const busy = new Set(sources.flatMap(p => [...p.inflight.keys()]));
        const budget = movie ? Math.min(24, sources.length*12) : 12;
        const capacity = () => sources.some(p=>p.inflight.size < Math.floor(p.windowSize));
        if (!capacity() || busy.size >= budget) return;
        const free = sources.filter(p=>p.inflight.size < Math.floor(p.windowSize));
        const eligible = i => hashes[i] && !chunkStore.has(i) && !busy.has(i) &&
            !(retries.get(i)?.resumeAt > now) && free.some(p=>p.hasChunks.has(i));
        let ranked, deadlines;
        const cursor = stream.cursor();
        if (movie) {
            const guests = [myId,...swarmPeers.keys()].filter(id=>id!==hostId).sort();
            deadlines = chunkScheduler.deadlines({cursor,total:totalChunksExpected,
                duration:video.duration,rate:video.playbackRate,buffered:bufferedSeconds(),target:targetSeconds});
            ranked = chunkScheduler.videoOrder({total:totalChunksExpected,cursor,deadlines,
                wanted,urgent:urgentChunkRequests,guests,self:myId,sources,hostId,eligible});
        } else {
            const rarity = new Map();
            for (let i=0;i<totalChunksExpected;i++)
                if (eligible(i)) rarity.set(i,sources.filter(p=>p.hasChunks.has(i)).length);
            ranked = chunkScheduler.rankMissingChunks([...rarity.keys()],urgentChunkRequests,rarity);
        }
        for (const index of ranked) {
            if (busy.size >= budget || !capacity()) break;
            const state = retries.get(index);
            const owners = sources.filter(p => p.hasChunks.has(index));
            const priority = wanted.includes(index) || urgentChunkRequests.has(index) ||
                (movie && index>=cursor && index<deadlines.end);
            const peer = chunkScheduler.chooseSource(owners,state,hostId,now,priority);
            if (!peer) continue;
            const requestId = ++requestNumber;
            if (!peer.queue.send({type:'REQUEST_CHUNK', mediaId:fileMetadata.mediaId, index, requestId, priority})) continue;
            const timeout = Math.max(state?.delay || CONFIG.REQUEST_TIMEOUT_MS,
                Math.min(12000, (peer.responseMs || 0)*4));
            peer.inflight.set(index, {requestId, offset:0, sent:now, deadline:now + timeout});
            busy.add(index);
        }
    }

    // --- File Metadata & Loading ---
    async function handleFileMetadata(meta) {
        if (meta.type !== 'video/mp4' || !video.canPlayType('video/mp4')) {
            showPlayer('Unsupported format. Use a compatible fast-start MP4.');
            return;
        }
        clearTimeout(startupTimer);
        showPlayer('Loading verified MP4 chunks...',true);
        // Let the scheduler recover a delayed first piece without starting an HTTP
        // response that would expire before the browser can read the MP4 header.
        if (!chunkStore.hasPayload(0)) {
            urgentChunkRequests.add(0);
            scheduleSwarmTick();
            startupTimer = setTimeout(() => {
                if (meta === fileMetadata && !chunkStore.hasPayload(0))
                    showPlayer('Waiting for the first verified chunk. Retrying automatically.',false,true);
            }, 15000);
            return;
        }
        try {
            const src = await stream.attach(meta);
            if (meta !== fileMetadata || !src) return;
            video.src = src;
            video.load();
            renderChunkAvailabilityCanvas();
            scheduleSwarmTick();
        } catch (error) {
            if (meta === fileMetadata) showPlayer(error.message, false, true);
        }
    }

    // Host file picker handler (lazy on-demand slicing; avoids loading entire 200MB+ file into RAM)
    if (elements.videoFilePicker) {
        elements.videoFilePicker.onchange = async (e) => {
            const file = e.target.files[0];
            if (!file || !isHost || elements.videoFilePicker.disabled) return;
            selection?.abort();
            const controller = selection = new AbortController();
            elements.fileInfoText.textContent = 'Verifying ' + file.name;
            let prepared;
            try {
                const binary = /\.bin$/i.test(file.name) && (!file.type || file.type === 'application/octet-stream');
                if (!binary) {
                    if (!window.isSecureContext || !navigator.serviceWorker)
                        throw Error('Open this room on HTTPS or localhost for playback.');
                    const movie = await checkMp4(file, controller.signal);
                    const mp4 = file.type === 'video/mp4' ? file :
                        new File([file], file.name, {type:'video/mp4', lastModified:file.lastModified});
                    prepared = await prepareFile(mp4, controller.signal);
                    prepared.meta.movie = movie;
                } else prepared = await prepareFile(file, controller.signal);
            } catch (error) {
                if (!controller.signal.aborted) {
                    elements.fileInfoText.textContent = error.message;
                    showPlayer(error.message);
                }
                return;
            }
            const {meta, hashes} = prepared;
            const digest=await sha256(new TextEncoder().encode(hashes.join('')));
            if (controller.signal.aborted || !isHost) return;
            const epoch=hostEpoch;
            elements.videoFilePicker.disabled=true;
            const saved=await new Promise(resolve=>durable({type:'MEDIA_ACTIVE',
                mediaId:meta.mediaId,digest,hostEpoch,sequence:++sequence},resolve));
            elements.videoFilePicker.disabled=false;
            if (controller.signal.aborted || !isHost || hostEpoch!==epoch) return;
            if (!saved) {
                elements.fileInfoText.textContent='Could not confirm the movie change. Choose it again to retry.';
                elements.videoFilePicker.value='';
                return;
            }
            const {totalChunks} = meta;
            resetTransfer(meta, hashes, file);
            for (let i = 0; i < totalChunks; i++) chunkStore.addOwned(i);
            for (const peer of swarmPeers.values()) announce(peer);
            if (meta.type === 'application/octet-stream') {
                elements.fileInfoText.textContent = 'Sharing ' + file.name;
                updateDownloadProgressUI();
                return;
            }
            video.src = URL.createObjectURL(file.slice(0, file.size, 'video/mp4'));
            video.load();

            if (elements.fileInfoText) {
                elements.fileInfoText.innerText = `Loaded: ${file.name} (${(fileMetadata.size / (1024 * 1024)).toFixed(2)} MB, ${totalChunks} chunks)`;
            }

            renderChunkAvailabilityCanvas();
            updateDownloadProgressUI();
            addChatMessage('Host', `Shared video: ${file.name}`);
        };
    }

    function resetTimeline() {
        syncController.reset({hostId,hostEpoch,roomId:myRoomId,mediaId:fileMetadata?.mediaId});
        video.playbackRate = currentPlayoutRate = 1;
        lastRequest = -Infinity;
        lastSkewMs = 0;
        syncStateStatus = hostId ? 'Waiting for timeline' : 'No active host';
        updateTelemetryUI();
    }

    function requestSnapshot() {
        const channel = swarmPeers.get(hostId)?.control;
        if (isHost || !clock.samples.length || !fileMetadata || channel?.readyState !== 'open' ||
            performance.now()-lastRequest < 750) return;
        lastRequest = performance.now();
        try {
            channel.send(JSON.stringify({type:'SYNC_REQUEST',version:1,roomId:myRoomId,
                hostEpoch,mediaId:fileMetadata.mediaId}));
        } catch (error) {
            console.warn('Cannot request playback snapshot',safeRtcError(error));
            channel.close();
        }
    }

    function sendTimeline(action, onlyPeer) {
        if (!isHost || fileMetadata?.type !== 'video/mp4' || video.readyState < 1 ||
            !clock.samples.length || video.seeking) return;
        if (action === 'play' && video.paused || action === 'pause' && !video.paused) return;
        if (action && action !== 'snapshot') revision++;
        const packet = JSON.stringify({
            type:action?'PLAY_CONTROL':'SYNC_BEACON',version:1,roomId:myRoomId,
            mediaId:fileMetadata.mediaId,hostEpoch,sequence:++sequence,revision,action,
            sentAt:getSynchronizedGlobalTime(),position:video.currentTime,
            rate:1,state:video.paused || video.ended ? 'paused':'playing'
        });
        for (const peer of onlyPeer ? [onlyPeer] : swarmPeers.values()) {
            const channel = action ? peer.control : peer.syncChannel;
            if (channel?.readyState !== 'open' || (!action && channel.bufferedAmount > 8192)) continue;
            try { channel.send(packet); }
            catch (error) {
                console.warn('Playback channel unavailable',safeRtcError(error));
                if (action) channel.close();
            }
        }
        // The reliable P2P action has already been sent. Journal only scalar state.
        if (action && durableState) {
            const {mediaId,position,state,rate}=JSON.parse(packet);
            durable({type:'PLAY_CONTROL',mediaId,position,state,rate,action,hostEpoch,sequence});
        }
    }

    function receiveTimeline(peer,data,reliable) {
        if (swarmPeers.get(peer.peerId) !== peer || peer.control?.readyState !== 'open' ||
            typeof data !== 'string' || data.length > 16384 || fileMetadata?.type !== 'video/mp4') return;
        let msg;
        try { msg = JSON.parse(data); } catch { return; }
        if (isHost) {
            if (reliable && msg?.type === 'SYNC_REQUEST' && msg.version === 1 &&
                msg.roomId === myRoomId && msg.mediaId === fileMetadata.mediaId && msg.hostEpoch === hostEpoch &&
                performance.now()-(peer.lastSnapshot ?? -Infinity)>300) {
                peer.lastSnapshot = performance.now();
                sendTimeline('snapshot',peer);
            }
            return;
        }
        if (peer.peerId !== hostId || !clock.samples.length) return;
        if (syncController.accept(msg,peer.peerId,getSynchronizedGlobalTime(),reliable)) {
            applyTimeline();
        } else if (!syncController.frame || msg?.revision > syncController.frame.revision) {
            requestSnapshot();
        }
    }

    setInterval(() => {
        if (fileMetadata?.type !== 'video/mp4') return;
        if (isHost) return sendTimeline();
        const frame = syncController.frame;
        if (!frame || getSynchronizedGlobalTime()-frame.sentAt>2000) {
            if (video.playbackRate !== 1) video.playbackRate = currentPlayoutRate = 1;
            syncStateStatus = !hostId ? 'No active host' : hostId && swarmPeers.get(hostId)?.control?.readyState === 'open'
                ? 'Waiting for timeline' : 'Waiting for control channel';
            updateTelemetryUI();
            requestSnapshot();
        }
    }, CONFIG.SYNC_BEACON_INTERVAL_MS);

    const hostPlayback = document.getElementById('hostPlayback');
    function updateHostPlayback() {
        hostPlayback.disabled = !elements.videoElement.currentSrc || elements.videoElement.readyState < 1;
        hostPlayback.textContent = elements.videoElement.paused || elements.videoElement.ended ? '▶ Play' : '⏸ Pause';
    }
    hostPlayback.onclick = () => {
        if (elements.videoElement.paused) elements.videoElement.play().catch(error => addChatMessage('Player', error.message));
        else elements.videoElement.pause();
    };
    for (const event of ['loadedmetadata', 'emptied', 'play', 'pause', 'ended']) {
        elements.videoElement.addEventListener(event, updateHostPlayback);
    }
    for (const name of ['waiting','stalled','seeking','playing','pause','canplay','ended','error']) {
        video.addEventListener(name, () => {
            if (!video.hasAttribute('src') || fileMetadata?.type !== 'video/mp4') return;
            if (name === 'playing' || name === 'canplay') {
                stalledAt = 0;
                if (!video.error) playerFailure = false;
            }
            if (['waiting','seeking','stalled','error'].includes(name)) markStall();
            if (name === 'error' && video.error) {
                if (video.error.code === 3) stalledAt = 0;
                showPlayer(video.error.code === 3 ? 'Unsupported format or MP4 decoding failed.' :
                    'Playback interrupted. Check the source and retry.',false,true);
                return;
            }
            if (playerFailure || !enablePlayback.classList.contains('hidden')) return;
            if (video.ended) showPlayer('Playback ended');
            else if (video.seeking || video.readyState < 3)
                showPlayer(video.readyState ? 'Buffering verified chunks...' : 'Loading MP4...',true);
            else showPlayer(video.paused ? 'Ready - Paused' : 'Playing');
        });
    }
    video.addEventListener('timeupdate',() => {
        if (video.readyState>=3 && !video.seeking && !video.paused) {
            stalledAt = reloads = 0;
        }
        updateDownloadProgressUI();
    });
    video.addEventListener('progress',updateDownloadProgressUI);
    retryPlayback.onclick = () => {
        if (!fileMetadata) return;
        if (!isHost) { reloads = 0; retryStream(); }
        else {
            showPlayer('Reloading...',true);
            video.load();
        }
    };
    video.onplay = () => sendTimeline('play');
    video.onpause = () => sendTimeline('pause');
    video.onended = () => {
        if (isHost) sendTimeline('pause');
        else if (syncController.frame?.state==='playing') requestSnapshot();
    };
    video.onseeked = () => {
        if (isHost) return sendTimeline('seek');
        const frame=syncController.frame;
        if (frame?.state==='paused' && Math.abs(frame.position-video.currentTime)>0.05)
            requestSnapshot();
    };
    video.onloadedmetadata = () => isHost ? sendTimeline('snapshot') : requestSnapshot();
    video.addEventListener('canplay', () => {
        if (!isHost && syncController.frame) applyTimeline();
    });
    for (const name of ['waiting','seeking','pause']) {
        video.addEventListener(name, () => {
            if (isHost) return;
            syncController.resetFilter();
            video.playbackRate = currentPlayoutRate = 1;
        });
    }

    function playAsGuest() {
        const src = video.src;
        video.play().catch(error => {
            if (src !== video.src || error.name === 'AbortError') return;
            if (error.name === 'NotAllowedError') {
                enablePlayback.classList.remove('hidden');
                showPlayer('Playback blocked. Select Enable synchronized playback.');
            } else showPlayer('Playback failed. Check the MP4 and retry.',false,true);
        });
    }
    enablePlayback.onclick = playAsGuest;
    video.addEventListener('playing', () => {
        enablePlayback.classList.add('hidden');
        showPlayer('Playing');
    });

    function applyTimeline() {
        if (isHost || playerFailure || !video.hasAttribute('src')) return;
        if (syncController.frame.state === 'paused') enablePlayback.classList.add('hidden');
        const now = getSynchronizedGlobalTime();
        const target = projectedPosition(syncController.frame,now,video.duration);
        const ranges = video.buffered;
        let targetReady = false;
        for (let i=0; i<ranges.length; i++) {
            if (ranges.start(i)<=target && ranges.end(i)>=Math.min(video.duration,target+0.25))
                targetReady = true;
        }
        if (!video.seeking && !syncController.pending &&
            ((video.ended && syncController.frame.state==='playing' && target<video.duration-0.25) ||
            (syncController.frame.state==='paused' && Math.abs(target-video.currentTime)>0.05))) {
            requestSnapshot();
        }
        const decision = syncController.step({now,position:video.currentTime,duration:video.duration,
            paused:video.paused,seeking:video.seeking,buffering:video.readyState<3,
            bufferAhead:bufferedSeconds(),
            activation:!enablePlayback.classList.contains('hidden'),targetReady});
        if (decision.pause) video.pause();
        if (decision.seek !== undefined) {
            video.currentTime = decision.seek;
            seekCounts[decision.reason]++;
            if (decision.corrective) hardSeekCount++;
        }
        if (decision.play && !video.ended) playAsGuest();
        if (video.playbackRate !== decision.playbackRate) video.playbackRate = decision.playbackRate;
        currentPlayoutRate = decision.playbackRate;
        lastSkewMs = Math.round((decision.skew ?? 0)*1000);
        syncStateStatus = decision.status;
        if (decision.skew !== undefined) recordTelemetry(lastSkewMs,currentPlayoutRate,syncStateStatus);
        updateTelemetryUI();
    }

    // --- Telemetry Logging & Research CSV Export ---
    function recordTelemetry(skewMs, rate, status) {
        telemetryStore.add({
            timestamp: Date.now(),
            globalTime: getSynchronizedGlobalTime(),
            videoTime: elements.videoElement ? elements.videoElement.currentTime.toFixed(3) : 0,
            skewMs,
            playbackRate: rate,
            syncStatus: status,
            hardSeeks: hardSeekCount,
            chunksOwned: chunkStore.size,
            totalChunks: totalChunksExpected,
            peersCount: swarmPeers.size,
            seekReasons: Object.values(seekCounts).join('/'),
            windowMs: serverSample?.windowMs,
            buffer: bufferedSeconds().toFixed(2),
            fixtureBytes: fileMetadata?.size,
            simulated: injectedDrift,
            rttMs: Math.round(clock.rtt),
            offsetMs: Math.round(clock.offset)
        });
    }

    function exportCsvMetrics() {
        if (telemetryStore.entries.length === 0) {
            alert('No telemetry data collected yet. Start a session to record metrics.');
            return;
        }

        const blob = new Blob([telemetryStore.toCsv()], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `p2p_sync_telemetry_${Date.now()}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    }

    if (elements.exportCsvBtn) elements.exportCsvBtn.onclick = exportCsvMetrics;

    // Simulate intentional drift for live demonstration & testing
    if (elements.injectDriftBtn) {
        elements.injectDriftBtn.onclick = () => {
            if (elements.videoElement) {
                injectedDrift=true;
                elements.videoElement.currentTime += 0.450;
                addChatMessage('Test', 'Injected artificial +450ms drift to test adaptive playout controller.');
            }
        };
    }

    // --- UI Update Helpers ---
    function bufferedSeconds() {
        for (let i=0;i<video.buffered.length;i++) {
            if (video.buffered.start(i)<=video.currentTime && video.buffered.end(i)>=video.currentTime)
                return video.buffered.end(i)-video.currentTime;
        }
        return 0;
    }

    function updateDownloadProgressUI() {
        if (!totalChunksExpected) return;
        if (hostDeparted) {
            const sources = [...swarmPeers.values()].filter(p=>p.ready && p.bulkChannel.readyState==='open');
            const missing = chunkScheduler.missingCoverage(totalChunksExpected,chunkStore,hashes,sources);
            const state = missing ? missing+' unavailable (no connected source or verification hash). Cannot finish with current peers.'
                : chunkStore.size===totalChunksExpected ? 'File verified locally.' : 'Remaining chunks advertised by guests.';
            elements.swarmStatsText.textContent = 'Host left. '+chunkStore.size+'/'+totalChunksExpected+' chunks. '+state;
            return;
        }
        if (!isHost && fileMetadata.type === 'video/mp4') {
            const buffered = bufferedSeconds();
            const percent = Math.floor(100*chunkStore.size/totalChunksExpected);
            const waiting = stream.wanted()[0];
            elements.swarmStatsText.textContent = 'Downloaded: '+chunkStore.size+'/'+totalChunksExpected+
                ' chunks ('+percent+'%) | Buffered: '+buffered.toFixed(1)+' s'+
                (waiting !== undefined ? ' | Waiting for chunk '+waiting : '')+
                (retries.size ? ' | Retrying '+retries.size : '');
            return;
        }
        if (retries.size) {
            elements.swarmStatsText.textContent = 'Downloaded: ' + chunkStore.size + '/' + totalChunksExpected +
                ' chunks. Retrying ' + retries.size + ' automatically.';
            return;
        }
        if (!isHost && fileMetadata.type === 'application/octet-stream' && chunkStore.size === totalChunksExpected) {
            elements.swarmStatsText.textContent = 'Verified ' + fileMetadata.name + ' (' + chunkStore.size + ' chunks)';
            return;
        }
        const percent = Math.round((chunkStore.size / totalChunksExpected) * 100);
        if (elements.swarmStatsText) {
            elements.swarmStatsText.innerText = `Downloaded: ${chunkStore.size}/${totalChunksExpected} chunks (${percent}%) | Seeding active`;
        }


    }

    function updateTelemetryUI() {
        if (elements.telemetrySkew) {
            elements.telemetrySkew.innerText = `${lastSkewMs >= 0 ? '+' : ''}${lastSkewMs} ms`;
            elements.telemetrySkew.style.color = Math.abs(lastSkewMs) <= 30 ? '#4ade80' : (Math.abs(lastSkewMs) <= 500 ? '#facc15' : '#f87171');
        }
        if (elements.telemetryRate) elements.telemetryRate.innerText = `${currentPlayoutRate.toFixed(2)}x`;
        if (elements.telemetryState) elements.telemetryState.innerText = isHost ? 'Host clock' : syncStateStatus;
        if (elements.telemetrySeeks) elements.telemetrySeeks.innerText = hardSeekCount;
    }

    let peerTableTimer = null;
    function updatePeerDiagnosticsTable() {
        if (!elements.peerTableBody) return;
        if (peerTableTimer) return;
        peerTableTimer = setTimeout(() => {
            peerTableTimer = null;
            renderPeerDiagnosticsTableNow();
        }, 150);
    }

    function renderPeerDiagnosticsTableNow() {
        if (!elements.peerTableBody) return;
        elements.peerTableBody.innerHTML = '';

        renderRoom({peers:[...swarmPeers.values()],host:hostId,isHost,username:localDisplayName,
            store:chunkStore,file:fileMetadata,sample:serverSample,target:targetSeconds,buffer:bufferedSeconds(),
            seeks:seekCounts,sync:independentPlayback?'Local playback':syncStateStatus,
            logs:telemetryStore.entries.length,departed:hostDeparted && !independentPlayback});
        for (const [, peer] of swarmPeers) {
            const tr = document.createElement('tr');
            const sentMb = formatBytes(peer.bytesSent);
            const recvMb = formatBytes(peer.bytesReceived);
            const chunksHeld = peer.hasChunks.size;

            tr.innerHTML = `
                <td style="font-family: monospace;">${escapeHtml(peer.displayName)} (${peer.role})${peer.progress && peer.progress.mediaId===fileMetadata?.mediaId ?
                    ' - '+(peer.progress.value.bufferedMs/1000).toFixed(1)+' s buffered' : ''}</td>
                <td><span class="badge ${peer.connectionType.includes('Direct') ? 'badge-direct' : 'badge-relay'}">${peer.connectionType}</span></td>
                <td>${chunksHeld}/${totalChunksExpected || '?'}</td>
                <td>${sentMb} / ${recvMb}</td>
                <td>${peer.chunksSeeded}</td>
                <td>${peer.syncChannel && peer.syncChannel.readyState === 'open' ? '🟢 Active' : '🟡 Connecting'}</td>
                <td>${peer.bulkChannel?.readyState || 'connecting'}</td>
                ${trafficCells(peer)}
            `;
            elements.peerTableBody.appendChild(tr);
        }
    }

    let canvasRenderTimer = null;
    function scheduleCanvasRender() {
        if (canvasRenderTimer) return;
        canvasRenderTimer = setTimeout(() => {
            canvasRenderTimer = null;
            renderChunkAvailabilityCanvas();
        }, 250);
    }

    // Canvas visualizer for chunk availability matrix
    function renderChunkAvailabilityCanvas() {
        const canvas = elements.chunkCanvas;
        if (!canvas || !totalChunksExpected) return;

        const ctx = canvas.getContext('2d');
        const width = canvas.width;
        const height = canvas.height;
        ctx.clearRect(0, 0, width, height);

        const step = Math.max(1, Math.ceil(totalChunksExpected / width));
        const blockWidth = width / Math.ceil(totalChunksExpected / step);

        for (let i = 0, col = 0; i < totalChunksExpected; i += step, col++) {
            const x = col * blockWidth;
            if (chunkStore.has(i)) {
                ctx.fillStyle = '#10b981'; // Green: I have and am seeding this chunk
            } else {
                // Check if any peer has it
                let availableInSwarm = false;
                for (const [, p] of swarmPeers) {
                    if (p.hasChunks.has(i)) {
                        availableInSwarm = true;
                        break;
                    }
                }
                ctx.fillStyle = availableInSwarm ? '#0284c7' : '#334155'; // Blue: Available in swarm; Gray: Missing
            }
            ctx.fillRect(x, 0, Math.ceil(blockWidth), height);
        }
    }

    setInterval(()=>{
        const now = performance.now();
        let received = 0, jitter = 0;
        for (const peer of swarmPeers.values()) {
            peer.meter.sample(now,peer.bytesSent,peer.bytesReceived);
            received+=peer.meter.download;
            jitter=Math.max(jitter,peer.meter.jitter);
            if (isPeerHealthy(peer)) detectConnectionType(peer);
        }
        targetSeconds = bufferTarget(received,video.duration ? fileMetadata?.size/video.duration : 0,jitter);
        updatePeerDiagnosticsTable();
    },1000);

    document.getElementById('end-room').onclick = () => {
        if (isHost && confirm('End this room for everyone?'))
            socket.send({type:'END_ROOM',version:1,roomId:myRoomId});
    };
    bindDrop(()=>isHost);
    document.getElementById('localPlayback').onclick=()=>{
        if (!hostDeparted || hostId || !fileMetadata) return;
        independentPlayback=true;
        playAsGuest();
    };
    if (params.has('room')) document.getElementById('setupHeading').textContent='Join a watch party';
    elements.roomIdInput.addEventListener('keydown',event=>{
        if (event.key==='Enter') {
            const joining=params.has('room') || /^https?:/.test(elements.roomIdInput.value.trim());
            (joining ? elements.guestBtn : elements.hostBtn).click();
        }
    });
    // --- Room Modal & Join Setup ---
    function joinRoom(role) {
        let roomId = elements.roomIdInput.value.trim() || undefined;
        let inviteToken = new URLSearchParams(location.hash.slice(1)).get('invite') || undefined;
        if (roomId?.includes('://')) {
            try {
                const invite=new URL(roomId);
                if (invite.origin!==location.origin || role!=='guest') throw Error('Invalid invite');
                roomId=invite.searchParams.get('room');
                inviteToken=new URLSearchParams(invite.hash.slice(1)).get('invite');
                if (!roomId || !inviteToken) throw Error('Incomplete invite');
            } catch {
                document.getElementById('roomError').textContent='Use Join room with a full invitation link from this site.';
                return;
            }
        }
        localDisplayName = elements.displayNameInput.value.trim() || (role === 'host' ? 'Host' : 'Guest');

        if (socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({
                type: role === 'host' ? 'CREATE_ROOM' : 'JOIN_ROOM',
                version: 1, roomId,
                inviteToken: role === 'guest' ? inviteToken : undefined,
                displayName: localDisplayName
            }));
        } else {
            alert('Connecting to signaling server... Please retry in a moment.');
        }
    }

    if (elements.hostBtn) elements.hostBtn.onclick = () => joinRoom('host');
    if (elements.guestBtn) elements.guestBtn.onclick = () => joinRoom('guest');

    elements.copyRoomBtn.onclick = () => {
        inviteDialog.open();
        if (!socket.send({ type: 'GET_INVITE', version: 1, roomId: myRoomId })) inviteDialog.disconnected();
    };
    document.getElementById('leaveRoomBtn').onclick = () => {
        if (leavingRoom) return;
        if (!socket.send({ type:'LEAVE_ROOM',version:1,roomId:myRoomId })) return exitPage();
        document.getElementById('leaveRoomBtn').disabled=true;
        leavingRoom={id:String(socket.messageNumber),timer:setTimeout(exitPage,10000)};
    };

    // Check URL search params for auto-room fill
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.has('room') && elements.roomIdInput) {
        elements.roomIdInput.value = urlParams.get('room');
    }

    // --- Chat & Telemetry Messaging ---
    function addChatMessage(sender, text) {
        if (!elements.chatMessages) return;
        const p = document.createElement('p');
        p.className = 'chat-entry';
        p.innerHTML = `<strong>${escapeHtml(sender)}:</strong> ${escapeHtml(text)}`;
        if (elements.chatMessages.childElementCount >= 200) elements.chatMessages.firstElementChild.remove();
        elements.chatMessages.appendChild(p);
        elements.chatMessages.scrollTop = elements.chatMessages.scrollHeight;
    }

    function sendChat() {
        if (!elements.chatInput) return;
        const text = elements.chatInput.value.trim();
        if (!text) return;

        if (socket.readyState === WebSocket.OPEN) {
            if (durable({type:'ROOM_CHAT',text})) elements.chatInput.value = '';
        }
    }

    if (elements.sendChatBtn) elements.sendChatBtn.onclick = sendChat;
    if (elements.chatInput) {
        elements.chatInput.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') sendChat();
        });
    }

})();
