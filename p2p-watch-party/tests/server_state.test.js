const test = require('node:test');
const assert = require('node:assert/strict');
const { Repository } = require('../server/database');
const { RoomManager } = require('../server/room-manager');
const { PingMonitor, send, iceProvider, originPolicy } = require('../server/transport');
const { validate } = require('../server/signaling');

function state(t) {
    const repo = new Repository();
    t.after(() => repo.close());
    const manager = new RoomManager(repo, false);
    const host = {clientId:'peer_host', send(){}};
    const guest = {clientId:'peer_guest', send(){}};
    const roomId = 'state';
    manager.admit(host, {roomId, type:'CREATE_ROOM'});
    const room = manager.rooms.get(roomId);
    manager.admit(guest, {roomId, type:'JOIN_ROOM', inviteToken:room.inviteToken});
    return {repo, room, manager, host, guest};
}

test('progress advances only the author component and concurrent buffer reports converge', t => {
    const {repo, room, manager, host, guest} = state(t);
    const media = {type:'MEDIA_ACTIVE', mediaId:'movie', digest:'b'.repeat(64), hostEpoch:1, sequence:1};
    manager.record(host, room, media);
    const report = (ws, sequence, bufferedMs) => manager.record(ws, room,
        {type:'PEER_PROGRESS', sequence, chunks:4, bufferedMs, mediaId:media.mediaId});
    report(host, 1, 10);
    report(guest, 3, 40);
    report(guest, 1, 50);
    report(host, 1, 60);
    assert.deepEqual(room.bufferReport, {peerId:'peer_guest',mediaId:'movie',bufferedMs:40});
    const read = () => JSON.parse(repo.db.prepare("SELECT siblings FROM metadata WHERE field='roomBuffer'").get().siblings);
    assert.deepEqual(read().map(v=>v.vector), [{peer_guest:3},{peer_host:1}]);
    report(host, 2, 20);
    assert.equal(room.bufferReport.bufferedMs, 20);
    assert.deepEqual(read().map(v=>v.vector), [{peer_host:2},{peer_guest:3}]);
    manager.removeClient(guest);
    assert.equal(read().length, 1);
    manager.record(host, room, {...media,mediaId:'replacement',sequence:2});
    assert.equal(room.bufferReport, null);
    assert.equal(repo.db.prepare('SELECT count(*) n FROM metadata').get().n, 0);
});

test('migration installs room invariants and caps event history with a replay horizon', t => {
    const {repo,room} = state(t);
    assert.equal(repo.db.pragma('user_version',{simple:true}), 2);
    assert.throws(()=>repo.db.exec("UPDATE rooms SET snapshot='{}'"),/snapshot/);
    const insert = repo.db.transaction(() => {
        for(let i=0;i<10300;i++) repo.append(room,{kind:'ROOM_CHAT',id:String(i)});
    });
    insert();
    const size = repo.db.prepare('SELECT count(*) n FROM events').get().n;
    assert.ok(size >= 10000 && size < 10256);
    assert.equal(repo.find.get(room.generation,'server','0'), undefined);
    assert.ok(repo.find.get(room.generation,'server','10299'));
    assert.throws(()=>repo.append(room,{kind:'ROOM_CHAT',id:'10299'}), /UNIQUE/);
});

test('probe smoothing, hysteresis, degradation, recovery and stale samples', () => {
    const monitor = new PingMonitor();
    assert.equal(monitor.current(0).rttMs, null);
    monitor.update(96, 0);
    for (const sample of [101,99,104,102,101]) {
        monitor.update(sample, 1);
        assert.equal(monitor.current(1).windowMs, 250);
    }
    monitor.update(900, 2);
    assert.ok(monitor.current(2).rttMs < 900);
    assert.equal(monitor.current(2).windowMs, 3000);
    for (let i=3; i<10; i++) monitor.update(25, i);
    assert.equal(monitor.current(10).windowMs, 250);
    assert.deepEqual(monitor.current(46000), {rttMs:null, windowMs:1000});
});

test('delayed compaction cannot replace a more recent report, failed writes retain pending progress', t => {
    const {repo, room, manager, host, guest} = state(t);
    manager.compactor.enabled = true;
    manager.record(host, room, {type:'MEDIA_ACTIVE',mediaId:'m',digest:'a'.repeat(64),hostEpoch:1,sequence:1});
    const report = {type:'PEER_PROGRESS',mediaId:'m',sequence:1,chunks:1,bufferedMs:1};
    guest.rtt=500;
    manager.record(guest,room,report);
    manager.record(host,room,{...report,bufferedMs:2});
    const pending = [...manager.compactor.pending.values()];
    const first = Math.min(...pending.map(d=>d.due));
    repo.db.exec("CREATE TRIGGER fail_register BEFORE INSERT ON metadata BEGIN SELECT RAISE(ABORT,'injected'); END");
    assert.throws(()=>manager.compactor.flush(first), /injected/);
    assert.equal(manager.compactor.pending.size, 2);
    assert.equal(repo.db.prepare('SELECT count(*) n FROM diagnostics').get().n, 0);
    repo.db.exec('DROP TRIGGER fail_register');
    manager.compactor.flush(first);
    assert.equal(manager.compactor.pending.size, 1);
    assert.equal(room.bufferReport.peerId, 'peer_host');
    manager.compactor.flush(Infinity);
    assert.equal(room.bufferReport.peerId, 'peer_host');
    assert.equal(repo.db.prepare('SELECT count(*) n FROM diagnostics').get().n, 2);
});

test('v1 migration preserves pre-existing state and installs triggers once per database', t => {
    const fs = require('node:fs');
    const path = require('node:path');
    const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'db-upgrade-'));
    const file = path.join(dir,'test.sqlite');
    let repo = new Repository(file);
    t.after(()=>{
        if(repo.db.open) repo.close();
        fs.rmSync(dir,{recursive:true,force:true});
    });
    const manager = new RoomManager(repo);
    manager.admit({clientId:'peer_h',send(){}},{type:'CREATE_ROOM',roomId:'legacy'});
    const before=repo.recover();
    repo.db.exec(`
        DROP TRIGGER bounded_history;
        DROP TABLE history_cursors;
        DROP TRIGGER bounded_diagnostics;
        DROP TRIGGER consistent_room_snapshot;
        DROP INDEX event_history;
        DROP INDEX diagnostic_history;
        PRAGMA user_version=1;
    `);
    repo.close();
    for (let i=0; i<2; i++) {
        repo = new Repository(file);
        assert.equal(repo.db.pragma('user_version',{simple:true}), 2);
        assert.deepEqual(repo.recover(), before);
        assert.equal(repo.db.prepare('SELECT count(*) n FROM events').get().n, 2);
        assert.equal(repo.db.pragma('integrity_check',{simple:true}), 'ok');
        repo.close();
    }
});

test('origin, configuration, slow receiver and 2 GiB piece limits', () => {
    assert.throws(()=>originPolicy({NODE_ENV:'production'}), /WATCH_ORIGIN/);
    const check = originPolicy({WATCH_ORIGIN:'https://party.example.test'});
    assert.equal(check({origin:'https://party.example.test'}), true);
    assert.equal(check({origin:'https://party.example.test.invalid'}), false);
    assert.equal(check({}), false);
    assert.throws(()=>iceProvider({WATCH_TURN_URLS:'turn:example.test:3478'}), /SECRET/);
    assert.deepEqual(iceProvider({})('peer_1'), []);
    let code;
    send({bufferedAmount:524288,close(value){code=value},send(){assert.fail('full queue')}},{type:'TEST'});
    assert.equal(code, 1013);
    const progress = {type:'PEER_PROGRESS',mediaId:'a',sequence:1,bufferedMs:0,chunks:32768};
    assert.ok(!validate(progress));
    assert.equal(validate({...progress,chunks:32769}),'INVALID_PROGRESS');
    assert.ok(!validate({type:'CHUNK_INTEGRITY',mediaId:'a',index:32767}));
    assert.equal(validate({type:'CHUNK_INTEGRITY',mediaId:'a',index:32768}),'INVALID_INDEX');
});
