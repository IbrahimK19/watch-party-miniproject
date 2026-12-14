const assert=require('node:assert/strict');
const {once}=require('node:events');
const WS=require('ws');
process.env.NODE_ENV='production';
process.env.WATCH_DB=':memory:';
process.env.WATCH_ORIGIN='https://watch.example.test';
const {server,shutdown}=require('../dist/server/index');
async function smoke(){
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    const host='127.0.0.1:'+server.address().port;
    for(const path of ['/','/js/app.js','/sw.js','/api/status']){
        const response=await fetch('http://'+host+path);
        assert.equal(response.status,200);
        assert.ok(response.headers.has('Content-Security-Policy'));
        if(path==='/api/status')assert.equal((await response.json()).status,'online');
        else assert.ok((await response.text()).length>100);
    }
    const socket=new WS('ws://'+host,{origin:process.env.WATCH_ORIGIN});
    const [msg]=await once(socket,'message');
    assert.equal(JSON.parse(msg).type,'WELCOME');
    socket.close();
    console.log('Production package passed assets, headers, status and authorized WebSocket smoke');
}
smoke().catch(error=>{console.error(error);process.exitCode=1}).finally(shutdown);
