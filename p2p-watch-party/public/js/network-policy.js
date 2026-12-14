// Throughput is verified application payload per second. ICE RTT is independent.
 /** @param {RTCStatsReport} stats */
export function selectedPath(stats) {
    for (const report of stats.values()) {
        if (report.type !== 'transport' || !report.selectedCandidatePairId) continue;
        const pair = stats.get(report.selectedCandidatePairId);
        if (!pair) continue;
        const ends = [pair.localCandidateId,pair.remoteCandidateId].map(id=>stats.get(id)?.candidateType);
        const path = ends.includes('relay') ? 'TURN Relay'
            : ends.every(type=>['host','srflx','prflx'].includes(type)) ? 'Direct P2P' : 'Unknown';
        const seconds = pair.currentRoundTripTime;
        return {path,rttMs:Number.isFinite(seconds) ? seconds*1000 : null};
    }
    return {path:'Unknown',rttMs:null};
}

/** @param {number} throughput @param {number} bitrate @param {number} jitter */
export function bufferTarget(throughput,bitrate,jitter) {
    const deficit = throughput>0 && bitrate>0 ? Math.max(0,bitrate/throughput-1) : 0;
    return Math.min(20,6+Math.ceil(deficit*4+Math.max(0,jitter-30)/50));
}

export class UploadBudget {
    next = 0;
    /** Reserve one piece across all peers. Return milliseconds until a retry.
     * @param {number} now @param {number} bytes @param {number} kib @param {boolean} starved
     */
    reserve(now,bytes,kib,starved) {
        const limit = starved ? Math.min(kib || Infinity,256) : kib;
        if (!limit) { this.next=now; return 0; }
        if (this.next>now) return this.next-now;
        this.next=now+bytes*1000/(1024*limit);
        return 0;
    }
}

export class TrafficMeter {
    /** @param {number} now */
    constructor(now) {
        this.at=now;
        this.sent=this.received=this.upload=this.download=0;
        this.previous=this.jitter=0;
    }
    /** @param {number} now @param {number} sent @param {number} received */
    sample(now,sent,received) {
        const seconds=(now-this.at)/1000;
        if (seconds<0.25) return;
        this.upload=Math.max(0,sent-this.sent)/seconds;
        this.download=Math.max(0,received-this.received)/seconds;
        this.sent=sent;
        this.received=received;
        this.at=now;
    }
    /** @param {number} ms */
    observeResponse(ms) {
        if (this.previous) this.jitter=0.8*this.jitter+0.2*Math.abs(this.previous-ms);
        this.previous=ms;
    }
}

/** Browser negotiation messages can include raw ICE candidates or SDP.
 * @param {unknown} error
 */
export function safeRtcError(error) {
    const categories=['OperationError','InvalidStateError','InvalidAccessError','SyntaxError',
        'NotSupportedError','NetworkError','TypeError','RTCError'];
    return error instanceof Error && categories.includes(error.name) ? error.name : 'RTC error';
}
