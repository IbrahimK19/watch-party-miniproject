const MEMORY_LIMIT = 32 * 1024 ** 2;
const PREFIX = 'watch-party-cache-v1-';

function cacheError(cause) {
    const quota = cause?.name === 'QuotaExceededError';
    const error = new Error(quota
        ? 'Browser storage is full. Free space and rejoin, or ask the host for a smaller file.'
        : 'Browser storage unavailable. Allow site storage and rejoin, or try a file up to 32 MiB.',
    {cause});
    error.name = quota ? 'QuotaExceededError' : 'CacheError';
    return error;
}

function removeDatabase(name) {
    const request = indexedDB.deleteDatabase(name);
    request.onerror = () => console.warn('Temporary cache deletion failed',request.error);
}

// A crashed tab may never dispatch pagehide. Collect abandoned caches when a
// new transfer starts, skipping generations held by any other open tab.
async function reapCaches() {
    if (!indexedDB.databases || !navigator.locks) return;
    for (const {name} of await indexedDB.databases()) {
        if (!name?.startsWith(PREFIX)) continue;
        await navigator.locks.request(name,{ifAvailable:true},lock => {
            if (lock) removeDatabase(name);
        });
    }
}

class IndexedPieces {
    constructor() {
        this.name = PREFIX + crypto.randomUUID();
        this.ready = this.open();
    }

    async open() {
        if (navigator.locks) {
            await new Promise((resolve,reject) => {
                navigator.locks.request(this.name,() => new Promise(release => {
                    this.release = release;
                    resolve();
                })).catch(reject);
            });
        }
        if (this.closed) {
            this.release?.();
            throw new Error('Cache closed');
        }
        reapCaches().catch(error => console.warn('Cache cleanup failed',error));
        return new Promise((resolve,reject) => {
            const request = indexedDB.open(this.name,1);
            request.onupgradeneeded = () => request.result.createObjectStore('pieces');
            request.onerror = () => reject(request.error);
            request.onsuccess = () => {
                this.db = request.result;
                if (this.closed) this.db.close();
                resolve(this.db);
            };
        });
    }

    async transaction(mode,operation) {
        const db = await this.ready;
        if (this.closed) throw new Error('Cache closed');
        return new Promise((resolve,reject) => {
            const tx = db.transaction('pieces',mode);
            const request = operation(tx.objectStore('pieces'));
            // A put request can succeed even when the transaction subsequently
            // aborts due to quota. Defer the ownership change until commit.
            tx.oncomplete = () => resolve(request.result);
            tx.onabort = () => reject(tx.error ?? request.error);
        });
    }

    put(index,bytes) {
        return this.transaction('readwrite',store => store.put(bytes,index));
    }

    read(index) {
        return this.transaction('readonly',store => store.get(index));
    }

    delete(index) {
        return this.transaction('readwrite',store => store.delete(index));
    }

    close() {
        this.closed = true;
        this.db?.close();
        this.release?.();
        try {
            removeDatabase(this.name);
        } catch (error) {
            console.warn('Temporary cache deletion unavailable',error);
        }
    }
}

// A worker holds one exclusive file per generation. Node module tests and
// browsers without synchronous file access keep the IndexedDB path.
class FilePieces {
    constructor(meta) {
        this.worker = new Worker(new URL('./file-worker.js',import.meta.url),{type:'module'});
        this.jobs = new Map();
        this.nextId = 0;
        this.worker.onmessage = ({data}) => {
            if (data.closed) return this.dispose();
            if (data.unsupported && !this.closed) {
                this.worker.terminate();
                this.fallback=new IndexedPieces();
                for (const job of this.jobs.values()) {
                    clearTimeout(job.timer);
                    this.run(job.index,job.bytes).then(job.resolve,job.reject);
                }
                this.jobs.clear();
                return;
            }
            const job=this.jobs.get(data.id);
            if (!job) return;
            clearTimeout(job.timer);
            this.jobs.delete(data.id);
            if (data.error) job.reject(new DOMException(data.error,data.name));
            else job.resolve(data.bytes);
        };
        this.worker.onerror = () => this.dispose();
        this.worker.postMessage({size:meta.size,chunkSize:meta.chunkSize});
    }
    run(index,bytes) {
        if (this.fallback && !this.closed) return bytes ? this.fallback.put(index,bytes) : this.fallback.read(index);
        if (this.closed || this.jobs.size>=128) return Promise.reject(Error('Cache unavailable'));
        const id=++this.nextId;
        return new Promise((resolve,reject)=>{
            const timer=setTimeout(()=>this.dispose(),30000);
            this.jobs.set(id,{resolve,reject,timer,index,bytes});
            this.worker.postMessage({id,index,bytes});
        });
    }
    put(index,bytes) { return this.run(index,bytes); }
    read(index) { return this.run(index); }
    // Logical eviction removes the owning index. Its slot can be overwritten.
    async delete() { return; }
    dispose() {
        clearTimeout(this.timeout);
        this.closed=true;
        for (const job of this.jobs.values()) {
            clearTimeout(job.timer);
            job.reject(Error('Cache worker closed'));
        }
        this.jobs.clear();
        this.worker.terminate();
    }
    close() {
        if (this.closed) return;
        this.closed=true;
        if (this.fallback) return this.fallback.close();
        this.worker.postMessage({close:true});
        this.timeout=setTimeout(()=>this.dispose(),3000);
    }
}

function createStore(meta) {
    if (meta.size>64*1024**2 && globalThis.navigator?.locks && globalThis.Worker &&
        globalThis.navigator.storage?.getDirectory)
        return new FilePieces(meta);
    return new IndexedPieces();
}

export class ChunkStore {
    get backend() {
        return this.disk instanceof FilePieces && !this.disk.fallback ? 'OPFS' : this.disk ? 'IndexedDB' : 'Memory';
    }
    constructor(createDisk = createStore) {
        this.createDisk = createDisk;
        this.chunks = new Map();
        this.owned = new Set();
        this.diskPieces = new Map();
        this.onHide = event => {
            if (!event.persisted) this.clear();
        };
        this.clear();
    }

    configure(meta) {
        this.clear();
        this.meta = meta;
        if (meta.size > MEMORY_LIMIT) globalThis.addEventListener?.('pagehide',this.onHide);
    }

    get size() {
        return this.owned.size;
    }

    clear() {
        globalThis.removeEventListener?.('pagehide',this.onHide);
        this.meta = null;
        this.disk?.close();
        this.disk = null;
        this.pending = new Set();
        this.memoryBytes = this.diskBytes = 0;
        this.diskPieces.clear();
        this.chunks.clear();
        this.owned.clear();
    }

    // Caller verifies SHA-256 against the host manifest before handing off bytes.
    async put(index,buffer) {
        const meta = this.meta;
        if (!meta || !Number.isInteger(index) || index < 0 || index >= meta.totalChunks ||
            !(buffer instanceof ArrayBuffer) ||
            buffer.byteLength !== Math.min(meta.chunkSize,meta.size - index * meta.chunkSize))
            throw new RangeError('Invalid media piece');
        const generation = this.pending;
        if (this.has(index) || generation.has(index)) return false;
        if (meta.size <= MEMORY_LIMIT) {
            this.add(index,buffer);
            return true;
        }
        generation.add(index);
        try {
            this.disk ??= this.createDisk(meta);
            await this.disk.put(index,buffer);
            if (generation !== this.pending) return false;
            this.diskPieces.set(index,buffer.byteLength);
            this.diskBytes += buffer.byteLength;
            this.add(index);
            return true;
        } catch (error) {
            if (generation !== this.pending) return false;
            throw cacheError(error);
        } finally {
            generation.delete(index);
        }
    }

    async read(index) {
        if (!this.diskPieces.has(index)) return this.get(index);
        const disk = this.disk;
        try {
            const bytes = await disk.read(index);
            if (disk !== this.disk || !this.diskPieces.has(index)) return;
            if (!(bytes instanceof ArrayBuffer) || bytes.byteLength !== this.diskPieces.get(index))
                throw new Error('Missing or truncated cache record');
            return bytes;
        } catch (error) {
            if (disk !== this.disk) return;
            this.delete(index);
            throw cacheError(error);
        }
    }

    has(index) {
        return this.owned.has(index);
    }

    hasPayload(index) {
        return this.chunks.has(index) || this.diskPieces.has(index);
    }

    get(index) {
        return this.chunks.get(index);
    }

    add(index, arrayBuffer) {
        if (arrayBuffer !== undefined) {
            this.memoryBytes += arrayBuffer.byteLength - (this.chunks.get(index)?.byteLength ?? 0);
            this.chunks.set(index, arrayBuffer);
        }
        this.owned.add(index);
    }

    addOwned(index) {
        this.owned.add(index);
    }

    delete(index) {
        if (this.diskPieces.has(index)) {
            this.diskBytes -= this.diskPieces.get(index);
            this.diskPieces.delete(index);
            this.disk.delete(index).catch(error => console.warn('Cache eviction failed',error));
        }
        this.memoryBytes -= this.chunks.get(index)?.byteLength ?? 0;
        this.chunks.delete(index);
        return this.owned.delete(index);
    }

    indices() {
        return Array.from(this.owned);
    }

    [Symbol.iterator]() {
        return this.owned[Symbol.iterator]();
    }
}
