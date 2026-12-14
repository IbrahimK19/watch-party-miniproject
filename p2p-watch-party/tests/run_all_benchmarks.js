// Deterministic clock simulation. Use --swarm for measured browser distribution.
const assert = require('node:assert/strict');
async function run() {
    const {SyncController}=await import('../public/js/sync-controller.js');
    const room={hostId:'h',roomId:'r',mediaId:'m',hostEpoch:1};
    const dt=.15, count=1200;
    for (const predictive of [false,true]) {
        const controller=new SyncController();
        controller.reset(room);
        let position=0, rate=1, adjustments=0, seeks=0;
        const errors=[];
        for (let i=0;i<count;i++) {
            const now=i*dt*1000;
            // Identical oscillator error, periodic beacon jitter and timeline disturbances.
            if (i) position+=dt*rate*1.002;
            if (i===150) position+=.45;
            if (i===450) position-=.45;
            if (i===850) position+=1.5;
            const target=i*dt+.015*Math.sin(i*.23);
            const error=position-target;
            errors.push(1000*Math.abs(error));
            if (!predictive) {
                if (Math.abs(error)>.05) { position=target; seeks++; }
                continue;
            }
            const msg={...room,version:1,sequence:i+1,revision:1,sentAt:now,
                type:i?'SYNC_BEACON':'PLAY_CONTROL',action:'snapshot',position:target,state:'playing',rate:1};
            assert.ok(controller.accept(msg,'h',now,i===0));
            const d=controller.step({now,position,duration:200,targetReady:true,bufferAhead:5});
            if (d.seek!==undefined) { position=d.seek; seeks++; }
            if (rate!==d.playbackRate) adjustments++;
            rate=d.playbackRate;
            assert.ok(rate>=.92 && rate<=1.08);
        }
        errors.sort((a,b)=>a-b);
        console.log(JSON.stringify({source:'deterministic simulation',controller:predictive?'predictive':'seek over 50 ms',
            samples:count,seeks,adjustments,meanMs:errors.reduce((a,b)=>a+b)/count,
            medianMs:(errors[599]+errors[600])/2,p95Ms:errors[Math.ceil(.95*count)-1],maxMs:errors.at(-1)}));
    }
}
run().catch(error=>{console.error(error);process.exitCode=1});
