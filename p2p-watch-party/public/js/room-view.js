// Keep room presentation independent of signaling and the transfer scheduler.
const byId = id => document.getElementById(id);
const text = (id,value) => {
    const node=byId(id);
    if (node.textContent!==value) node.textContent=value;
};
const amount = bytes => (bytes/1048576).toFixed(2)+' MiB';
const ms = value => Number.isFinite(value) ? value.toFixed(1)+' ms' : '—';
let previousRoster;

export function renderRoom({peers,host,isHost,username,store,file,sample,target,buffer,seeks,sync,logs,departed}) {
    const names = [[username+' (you)',true], ...peers.map(p=>[
        p.displayName+(p.peerId===host?' · host':''),p.ready])];
    const key=JSON.stringify(names);
    if (key!==previousRoster) {
        previousRoster=key;
        text('peopleCount',String(names.length));
        byId('roster').replaceChildren(...names.map(([name,ready])=>{
            const item=document.createElement('li');
            item.textContent=name+(ready?'':' · connecting');
            item.classList.toggle('connecting',!ready);
            return item;
        }));
    }
    const recent=sample && performance.now()-sample.at<25000 ? sample : null;
    const socketMs=recent?.rttMs;
    const connected=peers.filter(p=>p.ready).length;
    const health = !recent ? 'Checking connection' : socketMs>=300 ? 'Unstable connection'
        : connected<peers.length ? 'Connecting to viewers' : 'Connected';
    text('syncSummary',health+(file ? ' · '+(isHost?'Hosting':sync):''));
    text('socketRTT',ms(socketMs));
    text('windowMs',recent?.windowMs ? recent.windowMs+' ms':'—');
    text('journalStats',recent?.messagesSent!==undefined ?
        'Server to this connection · '+recent.messagesSent+' messages · '+recent.bytesSent+
        ' JSON bytes · '+recent.mediaBytes+' accepted binary bytes' : 'Waiting for server counters');
    text('reasonStats','Seek counts · Host seek '+seeks.seek+' · Pause alignment '+seeks.pause+
        ' · Snapshot '+seeks.snapshot+' · Drift '+seeks.drift);
    byId('localPlayback').hidden=!departed || !file || file.type!=='video/mp4' || !store.hasPayload(0);
    byId('injectDriftBtn').disabled=isHost || !file || !host || byId('localVideo').paused;
    byId('exportCsvBtn').disabled=!logs;
    if (!file) return;
    const uploaded = peers.reduce((n,p)=>n+p.bytesSent,0);
    const guestBytes=peers.reduce((n,p)=>n+(p.role==='guest'?p.bytesReceived:0),0);
    text('cacheStats',(isHost?'Local file':store.backend+' · '+amount(store.memoryBytes)+' in memory · '+
        amount(store.diskBytes)+' on disk')+' · '+buffer.toFixed(1)+' s playable · '+target+
        ' s prefetch target · '+amount(guestBytes)+' received from connected guests');
    const sending=peers.some(p=>p.meter.upload>0);
    text('transferSummary',(isHost?'Local video':Math.floor(store.size*100/file.totalChunks)+'% received')+
        ' · '+(sending?'Sharing · ':'')+amount(uploaded)+' sent to connected viewers');
}

export function trafficCells(peer) {
    const meter=peer.meter;
    const speed=bytes=>Math.round(bytes/1024);
    return '<td>'+speed(meter.upload)+' / '+speed(meter.download)+' KiB/s</td><td>'+
        ms(peer.rttMs)+'</td><td>'+ms(meter.previous ? meter.jitter : null)+'</td>';
}

export function bindDrop(isHost) {
    const area=byId('dropArea');
    const picker=byId('videoFilePicker');
    document.addEventListener('dragover',e=>{
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        if (isHost()) area.classList.add('drag');
    });
    document.addEventListener('dragleave',e=>{ if (!e.relatedTarget) area.classList.remove('drag'); });
    document.addEventListener('drop',e=>{
        e.preventDefault();
        area.classList.remove('drag');
        if (!isHost() || !e.dataTransfer.files.length) return;
        picker.files=e.dataTransfer.files;
        picker.dispatchEvent(new Event('change'));
    });
}
