// Exercise real loopback DataChannels with controlled application-layer faults.
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const {tab,tabs,errors,waitFor,delay} = require('./browser_rooms.cjs');
const [origin,hostDebug,guestDebug] = process.argv.slice(2);
const fixture = path.join(process.env.MP4_FIXTURES,'watch-48.mp4');
const file = fs.readFileSync(fixture);
const digest = createHash('sha256').update(file).digest('hex');

function observeHost() {
    const send = RTCDataChannel.prototype.send;
    window.link = {blackout:false,blockedFrames:0};
    RTCDataChannel.prototype.send = function(data) {
        if (this.label === 'bulk-stream' && data instanceof ArrayBuffer) {
            if (link.blackout) {
                link.blockedFrames++;
                return;
            }
        }
        return send.call(this,data);
    };
}

async function observeGuest() {
    const {ChunkStore} = await import('/js/chunk-store.js');
    const put = ChunkStore.prototype.put;
    const stats = window.net = {weak:false,requests:0,droppedIndex:null,droppedAttempts:0,
        delays:[],bytes:0,lastCommit:null,stalls:0,frames:0,firstFrameAt:null,startedAt:null};
    ChunkStore.prototype.put = async function(index,buffer) {
        const committed = await put.call(this,index,buffer);
        if (committed) {
            window.receiver = this;
            stats.bytes += buffer.byteLength;
            stats.lastCommit = performance.now();
        }
        return committed;
    };
    let playing = false;
    localVideo.addEventListener('playing',() => { playing = true; });
    localVideo.addEventListener('waiting',() => {
        if (playing && !localVideo.paused && !localVideo.seeking) stats.stalls++;
        playing = false;
    });
    localVideo.requestVideoFrameCallback(function frame() {
        stats.firstFrameAt ??= performance.now();
        stats.frames++;
        localVideo.requestVideoFrameCallback(frame);
    });
    const send = RTCDataChannel.prototype.send;
    RTCDataChannel.prototype.send = function(data) {
        if (this.label === 'bulk-stream' && typeof data === 'string') {
            const request = JSON.parse(data);
            if (request.type === 'REQUEST_CHUNK') {
                stats.requests++;
                if (request.index === stats.droppedIndex) stats.droppedAttempts++;
                if (stats.weak) {
                    if (stats.droppedIndex === null) {
                        stats.droppedIndex = request.index;
                        stats.droppedAttempts = 1;
                        return;
                    }
                    const delayMs = [25,240,80,170][stats.requests%4];
                    const start = performance.now();
                    setTimeout(() => {
                        if (this.readyState === 'open') {
                            stats.delays.push(performance.now()-start);
                            send.call(this,data);
                        }
                    },delayMs);
                    return;
                }
            }
        }
        return send.call(this,data);
    };
}

async function limit(host,kib) {
    const value = await host.read(`(() => {
        const control = document.getElementById('uploadLimit');
        control.value = '${kib}';
        control.dispatchEvent(new Event('change',{bubbles:true}));
        return control.value;
    })()`);
    assert.equal(value,String(kib));
}

const player = `({t:performance.now(),position:localVideo.currentTime,
    ready:localVideo.readyState,paused:localVideo.paused,rate:localVideo.playbackRate,
    frames:localVideo.getVideoPlaybackQuality().totalVideoFrames,status:playerStatus.textContent,
    seeking:localVideo.seeking,error:localVideo.error?.message,
    bytes:window.net?.bytes,stalls:window.net?.stalls})`;

async function trial(degraded) {
    const host = await tab(), guest = await tab('/',origin,guestDebug);
    const room = 'network-'+Date.now();
    await host.read('('+observeHost+')()');
    await guest.read('('+observeGuest+')()');
    await host.join(room,'Source','host');
    await guest.join(room,'Viewer','guest');
    await limit(host,512);
    const {root} = await host.call('DOM.getDocument');
    const {nodeId} = await host.call('DOM.querySelector',{nodeId:root.nodeId,selector:'#videoFilePicker'});
    await guest.read('net.startedAt=performance.now()');
    await host.call('DOM.setFileInputFiles',{nodeId,files:[fixture]});
    await waitFor(() => host.read('localVideo.readyState>=3'));
    const duration = await host.read('localVideo.duration');
    const bitrate = file.length / duration;
    await host.read('hostPlayback.click()',true);
    await waitFor(() => guest.read('net.frames>4 && localVideo.currentTime>0.25 && !localVideo.paused'));
    const startup = await guest.read('({ms:net.firstFrameAt-net.startedAt,bytes:net.bytes})');
    assert.ok(startup.bytes < file.length,'Playback must start before completion');
    await waitFor(() => guest.read('localVideo.currentTime>2'));
    if (degraded) {
        await guest.read('net.weak=true');
        await limit(host,128);
    }
    // Compare observed committed payload over the same wall-time window.
    const before = await guest.read(player);
    await delay(8000);
    const after = await guest.read(player);
    const bytesPerSecond = (after.bytes-before.bytes)*1000/(after.t-before.t);
    const capKiB = degraded ? 128 : 512;
    console.log('Playback sample',JSON.stringify({capKiB,startup,bytesPerSecond,
        mediaBytesPerSecond:bitrate,before,after}));
    assert.ok(bytesPerSecond>0 && (degraded ? bytesPerSecond<bitrate : bytesPerSecond>bitrate));
    assert.ok(bytesPerSecond < capKiB*1024*1.25,'Observed throughput exceeds configured cap plus burst allowance');
    assert.ok(!(await host.read('localVideo.paused')),'Guest buffering must not pause host');
    if (degraded) {
        await host.read('link.blackout=true');
        await waitFor(() => host.read('link.blockedFrames>0'));
        const [outageStart,guestBefore] = await Promise.all([host.read(player),guest.read(player)]);
        await delay(4000);
        const outageEnd = await host.read(player);
        const stalled = await guest.read(player);
        const blockedFrames = await host.read('link.blockedFrames');
        console.log('Media interruption',JSON.stringify({blockedFrames,
            intervalMs:outageEnd.t-outageStart.t,hostAdvance:outageEnd.position-outageStart.position,
            outageStart,outageEnd,guestBefore,guest:stalled}));
        assert.ok(outageEnd.position-outageStart.position>2.5);
        assert.equal(stalled.bytes,guestBefore.bytes,'Verified media advanced during an enforced blackout');
        assert.ok(stalled.bytes<file.length);
        await guest.read('net.weak=false');
        await limit(host,2048);
        const restored = await guest.read('performance.now()');
        await host.read('link.blackout=false');
        await waitFor(() => guest.read(`net.bytes>${stalled.bytes} && !localVideo.paused &&
            localVideo.readyState>=3 && localVideo.currentTime>${stalled.position+0.25}`));
        const resumed = await guest.read(player);
        const recoveryMs = resumed.t-restored;
        console.log('Recovered playback',JSON.stringify({recoveryMs,resumed}));
        assert.ok(recoveryMs<15000);
    } else {
        assert.ok(after.position-before.position>5 && after.frames>before.frames);
    }
    await waitFor(() => guest.read('net.bytes==='+file.length));
    const summary = await guest.read(`(async () => {
        const {sha256} = await import('/js/binary-transfer.js');
        const data = new Blob(Array.from({length:receiver.size},(_,index) => receiver.get(index)));
        return {digest:await sha256(await data.arrayBuffer()),verifiedBytes:net.bytes,
            requests:net.requests,stalls:net.stalls,droppedIndex:net.droppedIndex,
            attempts:net.droppedAttempts,delayed:net.delays.length,
            minDelay:net.delays.length ? Math.min(...net.delays) : null,
            maxDelay:net.delays.length ? Math.max(...net.delays) : null,
            completionMs:net.lastCommit-net.startedAt,
            path:peerTableBody.rows[0]?.cells[1]?.textContent};
    })()`);
    console.log('Completed',JSON.stringify(summary));
    assert.equal(summary.digest,digest);
    if (degraded) {
        assert.ok(summary.droppedIndex!==null && summary.attempts>=2);
        assert.ok(summary.delayed>1 && summary.maxDelay-summary.minDelay>50);
    }
    await guest.close();
    await host.close();
}

async function main() {
    assert.notEqual(hostDebug,guestDebug);
    console.log('Loopback Chrome network exercise',file.length,digest);
    await trial(false);
    await trial(true);
    assert.deepEqual(errors,[]);
    console.log('Both rooms completed without unexpected browser errors');
}

main().catch(async error => {
    console.error(error,errors.slice(0,2));
    process.exitCode = 1;
}).finally(async () => {
    for (const page of tabs) await page.close();
});
