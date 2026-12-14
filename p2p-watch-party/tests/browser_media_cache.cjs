// Browser storage and worker range adapter test, independent of the WebRTC suites.
const assert = require('node:assert/strict');
const {tab,tabs,errors,waitFor} = require('./browser_rooms.cjs');

async function exercise() {
    const {ChunkStore} = await import('/js/chunk-store.js');
    const {playerStream} = await import('/js/player-stream.js');
    const {CHUNK_SIZE} = await import('/js/binary-transfer.js');
    const store = new ChunkStore();
    const total = Math.ceil(32 * 1024 ** 2 / CHUNK_SIZE) + 1;
    const meta = {size:32 * 1024 ** 2 + 1, chunkSize:CHUNK_SIZE,totalChunks:total,
        mediaId:crypto.randomUUID(),type:'video/mp4'};
    store.configure(meta);
    const stream = playerStream(store,() => {});
    const url = await stream.attach(meta);
    const start = performance.now();
    for (let i=0;i<total;i+=12) {
        const writes = [];
        for (let j=i;j<Math.min(i+12,total);j++) {
            const count = j === total-1 ? 1 : CHUNK_SIZE;
            writes.push(store.put(j,new Uint8Array(count).fill(j%251).buffer));
        }
        if (!(await Promise.all(writes)).every(Boolean)) throw Error('Uncommitted cache write');
    }
    const writeMs = performance.now()-start;
    const response = await fetch(url,{headers:{Range:'bytes='+(CHUNK_SIZE-2)+'-'+(CHUNK_SIZE+1)}});
    const crossing = Array.from(new Uint8Array(await response.arrayBuffer()));
    const tail = await fetch(url,{headers:{Range:'bytes=-1'}});
    const last = Array.from(new Uint8Array(await tail.arrayBuffer()));
    // A concurrent generation on this origin must neither erase nor reuse the first.
    const other = new ChunkStore();
    other.configure(meta);
    await other.put(0,new Uint8Array(CHUNK_SIZE).fill(55).buffer);
    const first = new Uint8Array(await store.read(0))[0];
    const second = new Uint8Array(await other.read(0))[0];
    const large = new ChunkStore();
    const bigMeta={...meta,size:100*1024**2,totalChunks:1600};
    large.configure(bigMeta);
    await large.put(0,new Uint8Array(CHUNK_SIZE).fill(43).buffer);
    await large.put(1599,new Uint8Array(CHUNK_SIZE).fill(76).buffer);
    const largeCache=[large.backend,new Uint8Array(await large.read(0))[0],
        new Uint8Array(await large.read(1599))[0],large.memoryBytes,large.diskBytes];
    large.clear();
    const {memoryBytes,diskBytes,size} = store;
    const stale = store.put(0,new ArrayBuffer(CHUNK_SIZE));
    stream.clear();
    store.clear();
    other.clear();
    return {largeCache,memoryBytes,diskBytes,size,total,writeMs,first,second,crossing,last,
        status:response.status,duplicate:await stale};
}

async function main() {
    const page = await tab();
    // Use a same-origin document without the application's own STREAM_READ handler.
    // Like the application shell, give the test document an inline favicon.
    await page.call('Page.addScriptToEvaluateOnNewDocument',{source:`
        document.addEventListener('DOMContentLoaded',() => {
            const icon = document.createElement('link');
            icon.rel = 'icon';
            icon.href = 'data:,';
            document.head.appendChild(icon);
        },{once:true});`});
    await page.call('Page.navigate',{url:process.argv[2]+'/js/byte-range.js'});
    await waitFor(() => page.read("location.pathname==='/js/byte-range.js' && document.readyState==='complete'"));
    const metrics = await page.read('('+exercise+')()');
    console.log('IndexedDB cache and worker byte ranges',metrics);
    assert.deepEqual(metrics.largeCache,['OPFS',43,76,0,131072]);
    await waitFor(()=>page.read(`(async()=>{
        const root=await navigator.storage.getDirectory();
        for await (const name of root.keys()) if (name.startsWith('watch-video-')) return false;
        return true;
    })()`));
    assert.equal(metrics.memoryBytes,0);
    assert.equal(metrics.diskBytes,32 * 1024 ** 2 + 1);
    assert.equal(metrics.size,metrics.total);
    assert.equal(metrics.duplicate,false);
    assert.equal(metrics.status,206);
    assert.deepEqual(metrics.crossing,[0,0,1,1]);
    assert.deepEqual(metrics.last,[(metrics.total-1)%251]);
    assert.deepEqual([metrics.first,metrics.second],[0,55]);
    await waitFor(() => page.read("indexedDB.databases().then(dbs => !dbs.some(d => d.name.startsWith('watch-party-cache-v1-')))"));
    assert.deepEqual(errors,[]);
}

main().catch(error => {
    console.error(error,errors);
    process.exitCode = 1;
}).finally(async () => {
    for (const page of tabs) await page.close();
});
