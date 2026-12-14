'use strict';
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');

// Serialized into each isolated Chrome page, only for the fixed 48s fixture.
// Observe actual channel boundaries and the application's verified insertion.
async function traceTransfers(header, suppressAvailability) {
    const {ChunkScheduler} = await import('/js/chunk-scheduler.js');
    const {ChunkStore} = await import('/js/chunk-store.js');
    const trace = window.trace = {opened:0, requests:[], uploads:[], suppressed:0, unmatched:[], paths:{}};
    const send = RTCDataChannel.prototype.send;
    const choose = ChunkScheduler.prototype.chooseSource;
    const add = ChunkStore.prototype.add;
    const remotes = new WeakMap();
    const requests = new Map();
    const pending = new Map();
    const uploads = new WeakMap();
    const decoder = new TextDecoder();

    function decode(data) {
        const view = new DataView(data);
        return {
            mediaId:decoder.decode(new Uint8Array(data,0,36)),
            requestId:view.getUint32(36), index:view.getUint32(40),
            offset:view.getUint32(44), length:data.byteLength-header
        };
    }
    function receive({data}) {
        if (typeof data === 'string') return;
        const frame = decode(data);
        const req = requests.get(frame.requestId);
        if (!req || req.from !== remotes.get(this) || req.index !== frame.index ||
            req.mediaId !== frame.mediaId || frame.offset !== req.receivedBytes) {
            throw Error('Unexpected response on bulk channel');
        }
        req.receivedBytes += frame.length;
        req.lastFrameMs = performance.now();
    }
    ChunkScheduler.prototype.chooseSource = function(...args) {
        const peer = choose.apply(this,args);
        if (peer && !remotes.has(peer.bulkChannel)) {
            remotes.set(peer.bulkChannel,peer.peerId);
            const pair = peer.pc.sctp?.transport?.iceTransport?.getSelectedCandidatePair?.();
            const types = [pair?.local?.type,pair?.remote?.type];
            trace.paths[peer.peerId] = types.includes('relay') ? 'TURN' :
                types.every(Boolean) ? 'Direct' : 'Unknown';
            peer.bulkChannel.addEventListener('message',receive);
        }
        return peer;
    };
    ChunkStore.prototype.add = function(index,buffer) {
        // Match at dispatch. Chrome can finish a short final piece's digest
        // before the second message listener sees that one-frame response.
        // Frame observations join independently by request ID below.
        const req = pending.get(index);
        const result = add.call(this,index,buffer);
        if (!req) {
            trace.unmatched.push(index);
            return result;
        }
        req.verifiedBytes = buffer?.byteLength ?? this.diskPieces.get(index);
        req.verifiedMs = performance.now();
        return result;
    };
    RTCDataChannel.prototype.send = function(data) {
        if (this.label !== 'bulk-stream') return send.call(this,data);
        if (typeof data === 'string') {
            const msg = JSON.parse(data);
            if (suppressAvailability && ['HAVE_CHUNKS','HAVE_PIECE'].includes(msg.type)) {
                trace.suppressed++;
                return;
            }
            send.call(this,data);
            if (msg.type === 'BULK_HELLO') trace.opened++;
            if (msg.type === 'REQUEST_CHUNK') {
                const req = {from:remotes.get(this),mediaId:msg.mediaId,requestId:msg.requestId,
                    index:msg.index,sentMs:performance.now(),receivedBytes:0};
                requests.set(msg.requestId,req);
                pending.set(msg.index,req);
                trace.requests.push(req);
            }
            return;
        }
        send.call(this,data);
        const {mediaId,requestId,index,offset,length} = decode(data);
        if (!uploads.has(this)) uploads.set(this,new Map());
        const channel = uploads.get(this);
        if (offset === 0) {
            const item = {mediaId,requestId,index,sentBytes:0,firstFrameMs:performance.now(),
                ownedAtSend:window.store?.size,stored:window.store?.has(index),blocks:[]};
            channel.set(requestId,item);
            trace.uploads.push(item);
        }
        const item = channel.get(requestId);
        if (item.sentBytes !== offset) throw Error('Out-of-order outbound segments');
        item.sentBytes += length;
        item.blocks.push(length);
    };
}

async function measureDistribution({mode,peers,start,source,chunkSize}) {
    const total = Math.ceil(source.length/chunkSize);
    const ids = peers.map(p=>p.identity());
    assert.equal(new Set(ids).size,3);
    const traces = await Promise.all(peers.map(p=>p.read('trace')));
    const metrics = await Promise.all(peers.map(p=>p.read('metrics')));
    const hostBytes = metrics[0].sent;
    const guestBytes = metrics[1].sent + metrics[2].sent;
    const guestCompletionMs = metrics.slice(1).map(m=>m.done-start);
    const report = {mode,ids,chunkSize,total,hostBytes,guestBytes,guestCompletionMs,
        redundantBytes:hostBytes+guestBytes-source.length*2,
        pathsAtFirstRequest:traces.map(t=>t.paths), framePayloadCounts:{},
        blockedAdvertisements:traces.reduce((sum,t)=>sum+t.suppressed,0)};
    assert.ok(report.redundantBytes>=0);

    // Request numbers are local to a receiver. Only report unambiguous pairs
    // of matching source sends, channel receipts and verified store insertions.
    function upload(req) {
        const sender = traces[ids.indexOf(req.from)];
        const matching = sender.uploads.filter(u=>u.index===req.index && u.mediaId===req.mediaId &&
            u.requestId===req.requestId && u.sentBytes===req.verifiedBytes);
        return matching.length===1 ? matching[0] : null;
    }
    for (const [i,trace] of traces.entries()) {
        assert.deepEqual(trace.unmatched,[]);
        assert.equal(trace.uploads.reduce((sum,u)=>sum+u.sentBytes,0),metrics[i].sent);
        for (const {index,blocks} of trace.uploads) {
            let offset = index*chunkSize;
            for (const bytes of blocks) {
                // Chrome negotiates more than 16 KiB plus the protocol header.
                assert.equal(bytes,Math.min(16*1024,source.length-offset));
                report.framePayloadCounts[bytes] = (report.framePayloadCounts[bytes] || 0)+1;
                offset += bytes;
            }
        }
        if (!i) continue;
        const verified = trace.requests.filter(r=>r.verifiedBytes);
        assert.equal(verified.length,total,JSON.stringify(trace.requests.filter(r=>!r.verifiedBytes)));
        assert.equal(new Set(verified.map(r=>r.index)).size,total);
        for (const req of verified) {
            assert.ok(ids.includes(req.from) && req.from!==ids[i]);
            assert.equal(req.verifiedBytes,Math.min(chunkSize,source.length-req.index*chunkSize));
            assert.equal(req.receivedBytes,req.verifiedBytes);
            if (mode==='host-only') assert.equal(req.from,ids[0]);
            if (req.from===ids[0] || report.provenance) continue;
            const seeder = traces[ids.indexOf(req.from)];
            const first = seeder.requests.find(r=>r.index===req.index && r.mediaId===req.mediaId &&
                r.verifiedBytes===req.verifiedBytes && r.from===ids[0]);
            const sent = upload(req);
            if (!first || !upload(first) || !sent || !(sent.ownedAtSend<total)) continue;
            assert.ok(sent.stored && sent.ownedAtSend>0);
            assert.ok(first.verifiedMs<=sent.firstFrameMs);
            const offset = req.index*chunkSize;
            report.provenance = {
                original:ids[0], sender:req.from, receiver:ids[i], mediaId:req.mediaId,
                index:req.index, offset, verifiedBytes:req.verifiedBytes,
                sha256:createHash('sha256').update(source.subarray(offset,offset+req.verifiedBytes)).digest('hex'),
                sourceRequest:first.requestId, relayRequest:req.requestId, payloadBlocks:sent.blocks,
                seederVerifiedMs:first.verifiedMs, seederUploadMs:sent.firstFrameMs,
                piecesOwnedAtSend:sent.ownedAtSend, status:'Both stores reconstructed and byte-matched'
            };
        }
        // Compare intervals on a single receiver clock. Include only requests
        // with verified replies. Verification time is excluded from overlap.
        for (const a of verified) {
            if (report.overlap || a.from!==ids[0]) continue;
            const b = verified.find(b=>b.from!==a.from && b.index!==a.index &&
                Math.max(a.sentMs,b.sentMs)<Math.min(a.lastFrameMs,b.lastFrameMs));
            if (b) report.overlap = {receiver:ids[i],requests:[a,b]};
        }
    }
    if (mode==='host-only') {
        assert.ok(report.blockedAdvertisements>0);
        assert.equal(guestBytes,0);
    } else {
        assert.ok(report.provenance,'Missing verified partial-seeder chain');
        assert.ok(report.overlap,'Missing overlapping requests to two distinct sources');
    }
    return report;
}

module.exports = {traceTransfers,measureDistribution};
