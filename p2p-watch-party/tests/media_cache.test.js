const test = require('node:test');
const assert = require('node:assert/strict');
const runtime = import('../public/js/chunk-store.js');
const piece = 65536;
const limit = 32 * 1024 ** 2;
const meta = {size:limit+1,chunkSize:piece,totalChunks:513};

test('small files use the existing memory API, enforce lengths and count duplicates once', async () => {
    const {ChunkStore} = await runtime;
    const store = new ChunkStore(() => assert.fail('unexpected disk cache'));
    store.configure({...meta,size:limit,totalChunks:512});
    const bytes = new ArrayBuffer(piece);
    assert.ok(await store.put(0,bytes));
    assert.equal(await store.put(0,bytes),false);
    assert.equal(store.get(0),bytes);
    assert.equal(await store.read(0),bytes);
    await assert.rejects(store.put(512,bytes), RangeError);
    await assert.rejects(store.put(1,new ArrayBuffer(1)), RangeError);
    assert.equal(store.memoryBytes,piece);
    assert.equal(store.diskBytes,0);
    store.clear();
    assert.equal(store.size,0);
    assert.equal(store.memoryBytes,0);
    store.addOwned(0);
    assert.equal(store.hasPayload(0),false);
    assert.equal(await store.read(0),undefined);
});

test('disk ownership is advertised only after commit and the final piece may be short', async () => {
    const {ChunkStore} = await runtime;
    const gate = Promise.withResolvers();
    const bytes = new Uint8Array([42]).buffer;
    const store = new ChunkStore(() => ({
        put:() => gate.promise, read:async () => bytes, close() {}
    }));
    store.configure(meta);
    const pending = store.put(512,bytes);
    assert.equal(await store.put(512,bytes),false);
    assert.equal(store.has(512),false);
    assert.equal(store.size,0);
    gate.resolve();
    assert.ok(await pending);
    assert.equal(store.hasPayload(512),true);
    assert.equal(store.size,1);
    assert.equal(store.diskBytes,1);
    assert.equal(store.memoryBytes,0);
    assert.equal(store.get(512),undefined);
    assert.equal(await store.read(512),bytes);
    store.clear();
    assert.equal(store.diskBytes,0);
});

test('late writes and reads cannot leak into a replacement file even with identical metadata', async () => {
    const {ChunkStore} = await runtime;
    const write = Promise.withResolvers();
    const read = Promise.withResolvers();
    let closed = 0;
    const store = new ChunkStore(() => ({
        put:index => index === 0 ? Promise.resolve() : write.promise,
        read:() => read.promise, close:() => closed++
    }));
    store.configure(meta);
    const bytes = new ArrayBuffer(piece);
    await store.put(0,bytes);
    const reading = store.read(0);
    const writing = store.put(1,bytes);
    store.configure(meta);
    read.resolve(bytes);
    write.resolve();
    assert.equal(await reading,undefined);
    assert.equal(await writing,false);
    assert.equal(store.size,0);
    assert.equal(closed,1);
    store.clear();
});

test('a quota abort is actionable and never falls back to unbounded memory', async () => {
    const {ChunkStore} = await runtime;
    const store = new ChunkStore(() => ({
        async put(){throw new DOMException('full','QuotaExceededError')}, close() {}
    }));
    store.configure(meta);
    await assert.rejects(store.put(0,new ArrayBuffer(piece)),{
        name:'QuotaExceededError', message:/storage/i
    });
    assert.equal(store.has(0),false);
    assert.equal(store.memoryBytes,0);
    assert.equal(store.diskBytes,0);
    store.clear();
});

test('worker cancellation and replacement invalidate pending asynchronous disk reads',async t => {
    const {playerStream} = await import('../public/js/player-stream.js');
    const worker = Object.assign(new EventTarget(),{controller:{},register:async () => ({})});
    const previous = Object.getOwnPropertyDescriptor(globalThis,'navigator');
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:{serviceWorker:worker}});
    globalThis.window = {isSecureContext:true};
    t.after(() => {
        delete globalThis.window;
        if (previous) Object.defineProperty(globalThis,'navigator',previous);
        else delete globalThis.navigator;
    });
    const reads = [];
    const store = {
        hasPayload:i => i === 0,
        read() {
            const deferred = Promise.withResolvers();
            reads.push(deferred);
            return deferred.promise;
        }
    };
    const stream = playerStream(store,() => {});
    const path = await stream.attach({...meta,mediaId:'movie',type:'video/mp4'});
    const identity = Object.fromEntries(new URL(path,'https://localhost').searchParams);
    function request(index) {
        const port = {sent:[],postMessage(value){this.sent.push(value)},close(){this.closed=true}};
        const data = {type:'STREAM_READ',...identity,index};
        worker.dispatchEvent(Object.assign(new Event('message'),{ports:[port],data}));
        return port;
    }
    const cancelled = request(0);
    cancelled.onmessage();
    reads[0].resolve(new ArrayBuffer(piece));
    const replaced = request(0);
    const missing = request(1);
    assert.deepEqual(stream.wanted(),[1]);
    stream.clear();
    reads[1].resolve(new ArrayBuffer(piece));
    await Promise.all(reads.map(read => read.promise));
    assert.equal(cancelled.closed,true);
    assert.deepEqual(cancelled.sent,[]);
    assert.deepEqual(missing.sent,[{stale:true}]);
    assert.deepEqual(replaced.sent,[{stale:true}]);
    assert.deepEqual(stream.wanted(),[]);
});
