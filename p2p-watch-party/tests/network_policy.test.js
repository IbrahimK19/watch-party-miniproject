const test = require('node:test');
const assert = require('node:assert/strict');
const policy = import('../public/js/network-policy.js');

test('selected ICE path covers local and remote relay and missing reports', async () => {
    const {selectedPath} = await policy;
    const stats = new Map([
        ['transport',{type:'transport',selectedCandidatePairId:'pair'}],
        ['pair',{localCandidateId:'l',remoteCandidateId:'r',currentRoundTripTime:.18}],
        ['l',{candidateType:'host'}],['r',{candidateType:'srflx'}]
    ]);
    assert.deepEqual(selectedPath(stats),{path:'Direct P2P',rttMs:180});
    for (const id of ['l','r']) {
        stats.get(id).candidateType='relay';
        assert.equal(selectedPath(stats).path,'TURN Relay');
        stats.get(id).candidateType='host';
    }
    stats.delete('l');
    assert.equal(selectedPath(stats).path,'Unknown');
    stats.delete('transport');
    assert.equal(selectedPath(stats).rttMs,null);
});
test('aggregate pacing respects upload limit, locally starved video and clock noise',async()=>{
    const {UploadBudget,bufferTarget}=await policy;
    const budget=new UploadBudget();
    const next=now=>budget.reserve(now,65536,128,false);
    assert.equal(next(0),0);
    assert.equal(next(0),500);
    assert.equal(next(500),0);
    assert.equal(next(400),600);
    assert.equal(budget.reserve(1000,65536,0,true),0);
    assert.ok(budget.reserve(1000,65536,0,true)>0);
    assert.equal(bufferTarget(1000,500,10),6);
    assert.ok(bufferTarget(200,500,50)>6);
    assert.equal(bufferTarget(1,500,900),20);
});

test('negotiation error labels exclude session descriptions and identifiers', async () => {
    const {safeRtcError}=await policy;
    assert.equal(safeRtcError(new DOMException('sensitive test description','OperationError')),'OperationError');
    assert.equal(safeRtcError({name:'sensitive',message:'sensitive test description'}),'RTC error');
});
