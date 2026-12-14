const assert=require('node:assert/strict');
const path=require('node:path');
const {tab,tabs,waitFor,errors}=require('./browser_rooms.cjs');
const [origin,,debug]=process.argv.slice(2);
async function main() {
    const host=await tab(), guest=await tab('/',origin,debug);
    const room='atomic-'+Date.now();
    await host.join(room,'Host','host');
    await guest.join(room,'Observer','guest');
    const {root}=await host.call('DOM.getDocument');
    const {nodeId}=await host.call('DOM.querySelector',{nodeId:root.nodeId,selector:'#videoFilePicker'});
    const select=seconds=>host.call('DOM.setFileInputFiles',{nodeId,files:[
        path.join(process.env.MP4_FIXTURES,'watch-'+seconds+'.mp4')]});
    await select(2);
    await waitFor(()=>guest.read('localVideo.readyState>=3'));
    const before=await Promise.all([host,guest].map(p=>p.read('localVideo.src')));
    await select(48);
    await waitFor(()=>host.read("chatMessages.textContent.includes('PERSISTENCE_FAILED')"));
    assert.deepEqual(await Promise.all([host,guest].map(p=>p.read('localVideo.src'))),before);
    await host.read("chatInput.value='Retry';sendChatBtn.click()");
    await waitFor(()=>guest.read("chatMessages.textContent.includes('Retry')"));
    await select(48);
    await waitFor(()=>guest.read('localVideo.duration>40 && localVideo.readyState>=3'));
    await host.read('localVideo.play()',true);
    await waitFor(()=>guest.read('localVideo.currentTime>0.5 && !localVideo.paused'));
    await guest.navigate();
    await waitFor(()=>guest.read("localVideo.readyState>=3 && (!localVideo.paused || !enablePlayback.classList.contains('hidden'))"));
    if (await guest.read('localVideo.paused')) {
        console.log('Browser required activation after navigation');
        await guest.click('enablePlayback');
    }
    await waitFor(()=>guest.read('localVideo.currentTime>1 && !localVideo.paused'));
    assert.ok(await guest.read("roomDisplay.textContent.includes('(Guest)')"));
    await guest.read('localVideo.currentTime=localVideo.duration');
    await waitFor(()=>guest.read('localVideo.currentTime<35 && !localVideo.paused && !localVideo.seeking'));
    await host.read('localVideo.pause()');
    await waitFor(()=>guest.read('localVideo.paused'));
    const paused=await host.read('localVideo.currentTime');
    await guest.read('localVideo.currentTime=45');
    await waitFor(()=>guest.read('Math.abs(localVideo.currentTime-'+paused+')<0.05 && localVideo.paused'));
    console.log('Guest recovered from local EOF and a local seek while paused');
    await host.read("chatInput.value='test departure';sendChatBtn.click()");
    await waitFor(()=>guest.read("chatMessages.textContent.includes('test departure')"));
    await host.click('leaveRoomBtn');
    await waitFor(()=>host.read("chatMessages.textContent.includes('Could not leave')"));
    assert.equal(await host.read("!!sessionStorage.roomMembership && !hostControls.classList.contains('hidden')"),true);
    await host.read("chatInput.value='release departure';sendChatBtn.click()");
    await waitFor(()=>guest.read("chatMessages.textContent.includes('release departure')"));
    await host.click('leaveRoomBtn');
    await waitFor(()=>guest.read("roomDisplay.textContent.includes('No active host')"));
    console.log('Rejected departure preserved authority and token until a confirmed retry');
    assert.deepEqual(errors,[]);
    console.log('Rejected replacement retained prior sources, committed retry played and an active guest refreshed successfully');
}
main().catch(async error=>{
    console.error(error,errors.slice(0,2));process.exitCode=1;
    for(const page of tabs) console.log(await page.read('[roomDisplay.textContent,roomError.textContent,playerStatus.textContent,swarmStatsText.textContent,telemetryState.textContent,localVideo.currentTime,localVideo.paused]'));
})
    .finally(async()=>{for(const page of tabs)await page.close()});
