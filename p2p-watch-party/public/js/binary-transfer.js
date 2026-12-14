// Reliable bulk-stream v1. Hash pages come exclusively from the room host.
export const BLOCK_SIZE = 16 * 1024;
export const CHUNK_SIZE = 4 * BLOCK_SIZE; // SHA-256 piece
export const MAX_SIZE = 2 * 1024 ** 3;
export const PAGE = 128;
export const HEADER = 48;
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

/**
 * @typedef {{mediaId:string, name:string, type:string, size:number, chunkSize:number,
 *   blockSize:number, totalChunks:number, movie?:{offset:number,size:number}}} Metadata
 * @typedef {{requestId:number,offset:number,deadline?:number,bytes?:Uint8Array<ArrayBuffer>,verifying?:boolean}} Pending
 * @typedef {{size:number,data:string|ArrayBuffer,done?:()=>void,retries?:number}} QueueItem
 */

/** @param {Metadata} m */
export function validMetadata(m) {
    return !!m && typeof m.mediaId === 'string' && uuid.test(m.mediaId) &&
        typeof m.name === 'string' && m.name.length > 0 && m.name.length <= 255 &&
        !Array.from(m.name).some(c => c.charCodeAt(0)<32) &&
        ['video/mp4', 'video/webm', 'application/octet-stream'].includes(m.type) &&
        Number.isSafeInteger(m.size) && m.size > 0 && m.size <= MAX_SIZE &&
        (m.movie === undefined || (m.type === 'video/mp4' && m.movie !== null &&
            Number.isSafeInteger(m.movie.offset) && m.movie.offset >= 0 &&
            Number.isSafeInteger(m.movie.size) && m.movie.size >= 8 &&
            m.movie.offset <= m.size - m.movie.size)) &&
        m.blockSize === BLOCK_SIZE && m.chunkSize === CHUNK_SIZE && m.totalChunks === Math.ceil(m.size / CHUNK_SIZE);
}

/** @param {Metadata} m @param {number} index */
export function lengthAt(m, index) {
    if (!m || !Number.isInteger(index) || index < 0 || index >= m.totalChunks) return 0;
    return Math.min(CHUNK_SIZE, m.size - index * CHUNK_SIZE);
}

/** @param {BufferSource} buffer */
export async function sha256(buffer) {
    const hash = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
}

/** @param {File} file @param {AbortSignal} [signal] */
export async function prepareFile(file, signal) {
    const meta = {
        mediaId: crypto.randomUUID(), name: file.name, size: file.size,
        type: file.type || (/\.mp4$/i.test(file.name) ? 'video/mp4' :
            /\.webm$/i.test(file.name) ? 'video/webm' : 'application/octet-stream'),
        blockSize: BLOCK_SIZE, chunkSize: CHUNK_SIZE, totalChunks: Math.ceil(file.size / CHUNK_SIZE)
    };
    if (!validMetadata(meta)) throw Error('Select a nonempty MP4, WebM or binary file up to 2 GiB.');
    const hashes = [];
    for (let i = 0; i < meta.totalChunks; i += 8) {
        signal?.throwIfAborted();
        const block = await file.slice(i * CHUNK_SIZE, (i + 8) * CHUNK_SIZE).arrayBuffer();
        const jobs = [];
        for (let j = 0; j < block.byteLength; j += CHUNK_SIZE)
            jobs.push(sha256(block.slice(j, j + CHUNK_SIZE)));
        hashes.push(...await Promise.all(jobs));
    }
    if (hashes.length !== meta.totalChunks) throw Error('File changed while hashing');
    return {meta, hashes};
}

// Self-identifying segments avoid pairing an unrelated binary message with a text header.
/** @param {{mediaId:string,requestId:number,index:number}} message
 * @param {ArrayBuffer} buffer @param {number} limit */
export function frames({mediaId, requestId, index}, buffer, limit) {
    const result = [];
    if (!Number.isSafeInteger(limit) || limit <= HEADER) throw RangeError('SCTP message limit too small');
    for (let offset = 0; offset < buffer.byteLength; ) {
        const length = Math.min(BLOCK_SIZE - offset % BLOCK_SIZE, limit - HEADER, buffer.byteLength - offset);
        const data = new Uint8Array(HEADER + length);
        data.set(encoder.encode(mediaId));
        const view = new DataView(data.buffer);
        view.setUint32(36, requestId);
        view.setUint32(40, index);
        view.setUint32(44, offset);
        data.set(new Uint8Array(buffer, offset, length), HEADER);
        result.push(data.buffer);
        offset += length;
    }
    return result;
}

/** @param {Metadata} meta @param {string[]} hashes @param {Map<number,Pending>} pending
 * @param {unknown} data */
export async function receiveFrame(meta, hashes, pending, data) {
    if (!meta || !(data instanceof ArrayBuffer) || data.byteLength <= HEADER ||
        data.byteLength > HEADER + BLOCK_SIZE) return;
    const view = new DataView(data);
    const index = view.getUint32(40);
    const req = pending.get(index);
    const length = lengthAt(meta, index);
    if (!req || !length || req.verifying || req.requestId !== view.getUint32(36) ||
        decoder.decode(new Uint8Array(data, 0, 36)) !== meta.mediaId ||
        view.getUint32(44) !== req.offset || !hashes[index]) return;
    const bytes = new Uint8Array(data, HEADER);
    if (bytes.length > BLOCK_SIZE - req.offset % BLOCK_SIZE || req.offset + bytes.length > length) return;
    req.bytes ??= new Uint8Array(length);
    req.bytes.set(bytes, req.offset);
    req.offset += bytes.length;
    // A segment proves progress on this exact request, even on a slow link.
    if (req.deadline) req.deadline = Math.max(req.deadline,performance.now()+3000);
    if (req.offset !== length) return;
    req.verifying = true;
    const valid = await sha256(req.bytes) === hashes[index];
    if (pending.get(index) !== req) return;
    return {index, buffer: valid ? req.bytes.buffer : null};
}

export class BulkQueue {
    /** @param {RTCDataChannel} channel @param {number} limit @param {(error:unknown)=>void} onFailure */
    constructor(channel, limit, onFailure) {
        this.channel = channel;
        this.limit = Math.min(limit || Infinity, CHUNK_SIZE + HEADER);
        this.onFailure = onFailure;
        /** @type {QueueItem[]} */
        this.items = [];
        this.bytes = 0;
        channel.bufferedAmountLowThreshold = 256 * 1024;
        channel.onbufferedamountlow = () => this.drain();
    }

    /** @param {unknown} message */
    send(message) {
        return this.enqueue([JSON.stringify(message)]);
    }

    /** @param {(string|ArrayBuffer)[]} parts @param {()=>void} [done] */
    enqueue(parts, done) {
        if (this.closed || this.channel.readyState !== 'open') return false;
        if (!parts.length) return false;
        /** @type {QueueItem[]} */
        const items = parts.map(data => ({data, size: typeof data === 'string'
            ? encoder.encode(data).length : data.byteLength}));
        const size = items.reduce((sum, item) => sum + item.size, 0);
        if (this.bytes + size > 2 * 1024 ** 2 || this.items.length + items.length > 1024 ||
            items.some(item => item.size > this.limit)) return false;
        items[items.length-1].done = done;
        this.items.push(...items);
        this.bytes += size;
        this.drain();
        return !this.closed;
    }

    drain() {
        while (this.items.length && this.channel.readyState === 'open') {
            const item = this.items[0];
            if (this.channel.bufferedAmount + item.size > 1024 ** 2) return;
            try {
                if (typeof item.data === 'string') this.channel.send(item.data);
                else this.channel.send(item.data);
            } catch (error) {
                if (error instanceof Error && error.name === 'OperationError' && (item.retries = (item.retries || 0) + 1) <= 5) {
                    clearTimeout(this.timer);
                    this.timer = setTimeout(() => this.drain(), 100);
                    return;
                }
                this.close();
                this.onFailure(error);
                return;
            }
            this.items.shift();
            this.bytes -= item.size;
            item.done?.();
        }
    }

    close() {
        this.closed = true;
        clearTimeout(this.timer);
        this.channel.onbufferedamountlow = null;
        this.items.length = this.bytes = 0;
    }
}
