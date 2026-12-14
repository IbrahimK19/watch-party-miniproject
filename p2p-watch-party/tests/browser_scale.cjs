// Real, complete one-to-one transfer. Hash the guest stream incrementally in the guest.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {tab,tabs,delay,errors}=require('./browser_rooms.cjs');
const [origin,,debug]=process.argv.slice(2);
async function main() {
    const host = await tab(), guest = await tab('/',origin,debug,true);
    console.log('Temporary profile quota',await guest.read('navigator.storage.estimate()'));
    // Only the test page needs a streaming digest. Keep large bytes out of debugger JSON.
    const library=fs.readFileSync(require.resolve('js-sha256/build/sha256.js'),'utf8');
    assert.equal(await guest.read(library+'\n;typeof window.sha256.create'), 'function');
    const room='scale-'+Date.now();
    let completed=0;
    await host.join(room,'Source','host');
    await guest.read(`(async()=>{
        const {ChunkStore}=await import('/js/chunk-store.js');
        const configure=ChunkStore.prototype.configure;
        ChunkStore.prototype.configure=function(meta){
            window.store=this;
            window.first=null;
            window.stalls=0;
            return configure.call(this,meta);
        };
        localVideo.addEventListener('waiting',()=>{if(window.first && !localVideo.seeking) stalls++});
        localVideo.addEventListener('playing',()=>{
            if (!window.first) window.first={at:performance.timeOrigin+performance.now(),pieces:store.size};
        });
    })()`);
    await guest.join(room,'Viewer','guest');
    const {root}=await host.call('DOM.getDocument');
    const {nodeId}=await host.call('DOM.querySelector',{nodeId:root.nodeId,selector:'#videoFilePicker'});
    for (const mib of (process.env.SCALE_MIB || '100,500,1024,2048').split(',')) {
        console.log('Checking',mib,'MiB');
        const filename=path.join(process.env.MP4_FIXTURES,'watch-'+mib+'MiB.mp4');
        const size=fs.statSync(filename).size, total=Math.ceil(size/65536);
        assert.equal(size,Number(mib)*1024**2);
        const hash=createHash('sha256');
        for await(const block of fs.createReadStream(filename,{highWaterMark:65536})) hash.update(block);
        const expected=hash.digest('hex');
        const start=Date.now();
        await host.call('DOM.setFileInputFiles',{nodeId,files:[filename]});
        const ready=`fileInfoText.textContent.includes('Loaded: watch-${mib}MiB.mp4') && localVideo.readyState>=3`;
        while (!await host.read(ready)) {
            assert.ok(Date.now()-start<240000, await host.read('fileInfoText.textContent'));
            await delay(150);
        }
        const prepared=Date.now();
        console.log('Host prepared',mib,'MiB in',prepared-start,'ms');
        await host.read('localVideo.play()',true);
        const peak={guestHeap:0,hostHeap:0,guestBacking:0,hostBacking:0,retainedPayload:0};
        let row,progress=0,samples=0,at=prepared;
        for (;;) {
            row=await guest.read(`({backend:window.store?.backend,size:window.store?.meta?.size,received:window.store?.diskBytes,
                memory:window.store?.memoryBytes,first:window.first,stalls:window.stalls,
                status:playerStatus.textContent,time:localVideo.currentTime,frames:localVideo.getVideoPlaybackQuality().totalVideoFrames})`);
            if (row.size===size) {
                assert.doesNotMatch(row.status,/storage/i);
                if (row.received>progress) {progress=row.received; at=Date.now()}
                const heaps=await Promise.all([guest,host].map(p=>p.call('Runtime.getHeapUsage')));
                peak.guestHeap=Math.max(peak.guestHeap,heaps[0].usedSize);
                peak.hostHeap=Math.max(peak.hostHeap,heaps[1].usedSize);
                peak.guestBacking=Math.max(peak.guestBacking,heaps[0].backingStorageSize);
                peak.hostBacking=Math.max(peak.hostBacking,heaps[1].backingStorageSize);
                peak.retainedPayload=Math.max(peak.retainedPayload,row.memory);
                if (++samples%30===0) console.log(JSON.stringify({mib,progress,peak,status:row.status,time:row.time}));
                if (progress===size && row.first && row.frames>5) break;
            }
            assert.ok(Date.now()-at<45000,JSON.stringify(row));
            await delay(500);
        }
        const elapsed=Date.now()-prepared;
        assert.ok(row.first.pieces<total);
        assert.equal(peak.retainedPayload,0);
        await host.read('localVideo.pause()');
        console.log('Transfer complete',mib,'MiB in',elapsed,'ms. Reading back every piece.');
        const actual=await guest.read(`(async()=>{
            const digest=window.sha256.create();
            for(let i=0;i<${total};i+=16) {
                const batch=await Promise.all(Array.from({length:Math.min(16,${total}-i)},(_,n)=>store.read(i+n)));
                for(const piece of batch) {
                    if (!piece || piece.byteLength!==65536) throw Error('Incomplete readback');
                    digest.update(new Uint8Array(piece));
                }
            }
            return digest.hex();
        })()`);
        assert.equal(actual,expected);
        console.log(JSON.stringify({mib,size,sha256:expected,preparedMs:prepared-start,firstMs:Math.round(row.first.at-start),
            piecesAtStart:row.first.pieces,total,elapsedMs:elapsed,mibPerSec:+(mib*1000/elapsed).toFixed(2),
            samples,peak,backend:row.backend,stalls:row.stalls,frames:row.frames}));
        assert.deepEqual(errors,[]);
        completed++;
    }
    assert.ok(completed>0);
    console.log('Scale complete',completed);
    process.exitCode=0;
}
process.exitCode=1;
main().catch(error=>{console.error(error,errors.slice(0,2));process.exitCode=1})
    .finally(async()=>{for(const page of tabs)await page.close()});
