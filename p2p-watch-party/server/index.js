const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');
const { RoomManager } = require('./room-manager');
const { createSignalingHandler } = require('./signaling');
const { Repository } = require('./database');
const { iceProvider, originPolicy } = require('./transport');

const app = express();
const server = http.createServer(app);
const allowed = originPolicy(process.env);
const iceServers = iceProvider(process.env);
const wss = new WebSocket.Server({
    server, maxPayload: 65536,
    verifyClient(info, done) {
        if (!allowed(info)) return done(false, 403, 'Origin not allowed');
        if (wss.clients.size >= 256) return done(false, 503, 'Connection limit');
        done(true);
    }
});
const database = new Repository(process.env.WATCH_DB || path.join(__dirname,'../data/rooms.sqlite'));
const roomManager = new RoomManager(database,process.env.WATCH_COMPACTION!=='off',iceServers);
const flush = setInterval(()=>{
    try { roomManager.compactor.flush(); }
    catch (err) { console.error('Progress write failed',err); }
},20);
flush.unref();

app.disable('x-powered-by');
app.use((req, res, next) => {
    res.set({
        'Referrer-Policy': 'no-referrer',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'self'; connect-src 'self' ws: wss:; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"
    });
    next();
});
app.use(express.static(path.join(__dirname, '..', 'public')));

wss.on('connection', createSignalingHandler(roomManager));

const maintenance=setInterval(()=>{
    try {
        database.maintain();
    } catch (err) { console.error('Database maintenance failed',err); }
},60000);
maintenance.unref();

const heartbeatInterval = setInterval(() => {
    wss.clients.forEach(ws => {
        if (!ws.isAlive) {

            return ws.terminate();
        }
        ws.isAlive = false;
        if (ws.readyState===1) ws.probe();
    });
}, 30000);

wss.on('close', () => {
    clearInterval(heartbeatInterval);
    clearInterval(flush);
    clearInterval(maintenance);
    for (const room of roomManager.rooms.values()) for (const r of room.resumes.values()) clearTimeout(r.timer);
    try { roomManager.compactor.flush(Infinity); }
    catch (err) { console.error('Final progress write failed', err); }
    finally { database.close(); }
});

app.get('/api/status', (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({
        status: 'online',
        totalRooms: roomManager.rooms.size,
        totalConnections: wss.clients.size,
        serverTime: Date.now()
    });
});

function shutdown() {
    if (!server.listening) return;
    server.close();
    for (const ws of wss.clients) ws.close(1001,'Server restarting');
    wss.close();
}

const PORT = process.env.PORT || 3000;
if (require.main === module) {
    process.once('SIGTERM',shutdown);
    process.once('SIGINT',shutdown);
    server.listen(PORT, () => {
        console.log(`[P2P Mesh Signaling & NTP Server] Running on http://localhost:${PORT}`);
    });
}

module.exports = {
    shutdown,
    app,
    server,
    rooms: roomManager.rooms,
    wss,
    roomManager,
    database
};
