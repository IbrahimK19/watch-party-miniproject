const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const WS = require('ws');
const { randomBytes } = require('node:crypto');

process.env.WATCH_DB = ':memory:';
process.env.WATCH_STUN_URLS = 'stun:stun.example.test:3478';
process.env.WATCH_TURN_URLS = 'turn:relay.example.test:3478?transport=udp';
process.env.WATCH_TURN_SECRET = randomBytes(32).toString('hex');
const { server, wss, roomManager, database } = require('../server/index');

test('private status, origin checks, ICE, binary rejection and transactional host termination',
    { timeout: 12000 }, async t => {
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        const address = '127.0.0.1:' + server.address().port;
        const origin = 'http://' + address;
        const url = 'ws://' + address;
        const clients = [];
        t.after(async () => {
            for (const client of clients) client.terminate();
            server.close();
            await new Promise(resolve => wss.close(resolve));
        });
        async function connect() {
            const socket = new WS(url, { origin });
            clients.push(socket);
            const messages = [];
            socket.on('message', raw => messages.push(JSON.parse(raw)));
            async function take(type) {
                while (!messages.some(m => m.type === type)) await once(socket, 'message');
                return messages.splice(messages.findIndex(m => m.type === type), 1)[0];
            }
            const welcome = await take('WELCOME');
            assert.equal(welcome.iceServers, undefined);
            return { take, socket, send: data => socket.send(JSON.stringify(data)) };
        }
        const [host, guest] = await Promise.all([connect(), connect()]);
        const roomId = 'private-movie';
        host.send({ type: 'CREATE_ROOM', roomId });
        const joined = await host.take('JOINED_ROOM');
        const status = await fetch(origin + '/api/status');
        assert.equal(status.status, 200);
        assert.doesNotMatch(await status.text(), /private-movie|peer_|invite|token/iu);
        assert.equal(status.headers.get('referrer-policy'), 'no-referrer');
        const denied = new WS(url, { origin: 'https://foreign.example.test' });
        const [reason] = await once(denied, 'error');
        assert.match(reason.message, /403/);
        assert.equal(joined.iceServers.length, 2);
        assert.ok(joined.iceServers[1].credential);
        assert.equal(JSON.stringify(joined).includes(process.env.WATCH_TURN_SECRET), false);
        guest.send({ type: 'JOIN_ROOM', roomId, inviteToken: joined.inviteToken });
        const member = await guest.take('JOINED_ROOM');
        assert.ok(member.iceServers[1].credential !== joined.iceServers[1].credential);
        guest.socket.send(Buffer.alloc(16384));
        assert.equal((await guest.take('PROTOCOL_ERROR')).code, 'TEXT_REQUIRED');
        guest.send({ type: 'NTP_PING', t1: 1 });
        const metrics = await guest.take('NTP_PONG');
        assert.ok(!/inviteToken|resumeToken|credential/i.test(JSON.stringify(metrics)));
        assert.equal(metrics.mediaBytes, 0);
        assert.equal(metrics.rejectedBinaryBytes, 16384);
        assert.ok(metrics.messagesSent >= 2 && metrics.bytesSent > 0);
        assert.ok(Number.isFinite(metrics.rttMs));
        assert.ok([250, 1000, 3000].includes(metrics.windowMs));
        host.send({ type: 'MEDIA_ACTIVE', version:1, messageId:'movie',roomId,
            payload:{mediaId:'video',digest:'a'.repeat(64),hostEpoch:1,sequence:1} });
        await host.take('COMMITTED');
        guest.send({ type: 'PEER_PROGRESS', roomId, mediaId:'video', sequence:2, chunks:32768, bufferedMs:200 });
        const progress = await host.take('PEER_PROGRESS');
        assert.equal(progress.sequence, 2);
        assert.equal(progress.value.chunks, 32768);
        host.send({ type:'NTP_PING', t1:2 });
        assert.deepEqual((await host.take('NTP_PONG')).roomBuffer,
            {peerId:member.selfId, mediaId:'video', bufferedMs:200});
        guest.send({ type: 'END_ROOM', roomId });
        assert.equal((await guest.take('PROTOCOL_ERROR')).code, 'HOST_REQUIRED');
        const room = roomManager.rooms.get(roomId);
        database.db.exec("CREATE TRIGGER fail_close BEFORE UPDATE OF closed ON rooms WHEN NEW.closed=1 BEGIN SELECT RAISE(ABORT,'injected'); END");
        assert.throws(() => roomManager.endRoom(room.peers.get(joined.selfId).ws), /injected/);
        assert.equal(room.peers.size, 2);
        database.db.exec('DROP TRIGGER fail_close');
        host.send({ type: 'END_ROOM', version: 1, messageId: 'end', roomId, payload: {} });
        for (const peer of [guest, host]) assert.equal((await peer.take('ROOM_ENDED')).roomId, roomId);
        assert.equal(roomManager.clientToRoom.size, 0);
        assert.equal(database.recover().length, 0);
        guest.send({ type: 'JOIN_ROOM', roomId, resumeToken: member.resumeToken });
        assert.equal((await guest.take('PROTOCOL_ERROR')).code, 'UNKNOWN_ROOM');
        host.send({ type: 'CREATE_ROOM', roomId });
        const next = await host.take('JOINED_ROOM');
        assert.ok(next.inviteToken !== joined.inviteToken);
        guest.send({ type: 'JOIN_ROOM', roomId, inviteToken: joined.inviteToken });
        assert.equal((await guest.take('PROTOCOL_ERROR')).code, 'INVALID_INVITE');
        guest.send({ type: 'JOIN_ROOM', roomId, resumeToken: member.resumeToken });
        assert.equal((await guest.take('PROTOCOL_ERROR')).code, 'INVALID_RESUME');
    });
