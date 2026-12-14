// Dedicated worker only. Cached media never crosses the origin boundary.
const prefix='watch-video-';
const name=prefix+crypto.randomUUID();
let root, file, release, chunkSize, size, startupError;
let queue=Promise.resolve();

async function open(meta) {
    size=meta.size;
    chunkSize=meta.chunkSize;
    root=await navigator.storage.getDirectory();
    await new Promise((resolve,reject)=>{
        navigator.locks.request(name,()=>new Promise(unlock=>{
            release=unlock;
            resolve();
        })).catch(reject);
    });
    // A closed tab can be torn down before its asynchronous cleanup completes.
    for await (const entry of root.keys()) {
        if (!entry.startsWith(prefix) || entry===name) continue;
        await navigator.locks.request(entry,{ifAvailable:true},async lock=>{
            if (lock) await root.removeEntry(entry).catch(error=>console.warn('Cache cleanup',error.name));
        });
    }
    const handle=await root.getFileHandle(name,{create:true});
    file=await handle.createSyncAccessHandle();
}

async function processMessage({id,index,bytes,close,...meta}) {
    if (close) {
        try {
            file?.close();
            if (root) await root.removeEntry(name);
        } finally {
            release?.();
            self.postMessage({closed:true});
        }
        return;
    }
    if (!id) {
        if (!globalThis.FileSystemFileHandle?.prototype.createSyncAccessHandle) {
            self.postMessage({unsupported:true});
            return;
        }
        try { await open(meta); } catch (error) { startupError=error; }
        return;
    }
    try {
        if (startupError) throw startupError;
        const at=index*chunkSize;
        const length=Math.min(chunkSize,size-at);
        if (!Number.isSafeInteger(index) || index<0 || length<=0) throw RangeError('Cache index');
        if (bytes) {
            if (bytes.byteLength!==length || file.write(bytes,{at})!==length) throw Error('Short write');
            self.postMessage({id});
        } else {
            const buffer=new ArrayBuffer(length);
            if (file.read(buffer,{at})!==length) throw Error('Short read');
            self.postMessage({id,bytes:buffer},[buffer]);
        }
    } catch (error) {
        self.postMessage({id,error:error.message,name:error.name});
    }
}
self.onmessage=({data})=>{
    queue=queue.then(()=>processMessage(data)).catch(error=>console.warn('Cache operation failed',error.name));
};
