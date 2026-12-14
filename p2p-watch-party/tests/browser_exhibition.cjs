const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {tab,tabs,waitFor,errors}=require('./browser_rooms.cjs');
const [origin,,debug]=process.argv.slice(2);
async function viewport(page,width,height) {
    await page.call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});
}
async function capture(page,label) {
    const fit=await page.read('document.documentElement.scrollWidth<=innerWidth');
    assert.equal(fit,true,label+' overflow');
    const shot=await page.call('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});
    fs.mkdirSync('test-output/views',{recursive:true});
    fs.writeFileSync('test-output/views/'+label+'.png',Buffer.from(shot.data,'base64'));
}
async function main() {
    const host=await tab(), viewer=await tab('/',origin,debug);
    await viewport(host,1280,800);
    await viewport(viewer,390,844);
    await capture(host,'desktop');
    await capture(viewer,'mobile');
    const room='cinema-'+Date.now();
    await host.join(room,'Jamie','host');
    await host.click('copyRoomBtn');
    await waitFor(()=>host.read('inviteLink.value.length>10'));
    const invite=await host.read('inviteLink.value');
    await host.click('closeInviteBtn');
    await viewer.read("displayNameInput.value='Sam';roomIdInput.value="+JSON.stringify(invite));
    await viewer.click('guestBtn');
    await waitFor(()=>viewer.read("roomDisplay.textContent.includes('(Guest)')"));
    assert.equal(await viewer.read("document.getElementById('end-room').hidden"),true);
    await host.read("chatInput.value='All set?';sendChatBtn.click()");
    await viewer.read("chatInput.value='Ready!';sendChatBtn.click()");
    await waitFor(()=>host.read("chatMessages.textContent.includes('Ready!')"));
    // Exercise drop on the same File that the chooser would supply.
    await host.read("window.sourceInput=document.createElement('input');sourceInput.type='file';sourceInput.hidden=true;document.body.append(sourceInput)");
    const {root}=await host.call('DOM.getDocument');
    const {nodeId}=await host.call('DOM.querySelector',{nodeId:root.nodeId,selector:'input[type=file][hidden]'});
    await host.call('DOM.setFileInputFiles',{nodeId,files:[path.join(process.env.MP4_FIXTURES,'watch-48.mp4')]});
    await host.read(`(()=>{const dataTransfer=new DataTransfer();dataTransfer.items.add(sourceInput.files[0]);
        dropArea.dispatchEvent(new DragEvent('drop',{dataTransfer,bubbles:true}))})()`);
    await waitFor(()=>host.read('localVideo.readyState>=3'));
    await host.click('hostPlayback');
    await waitFor(()=>viewer.read('localVideo.currentTime>1 && !localVideo.paused'));
    await viewer.read('localVideo.volume=.22');
    assert.equal(await host.read('localVideo.volume'),1);
    await host.read('localVideo.playbackRate=1.5');
    await waitFor(()=>host.read('localVideo.playbackRate===1'));
    await waitFor(()=>viewer.read("swarmStatsText.textContent.includes('(100%)')"));
    await waitFor(()=>viewer.read("journalStats.textContent.includes('0 accepted binary bytes') && windowMs.textContent.includes('ms')"));
    await capture(host,'room');
    await capture(viewer,'guest');
    await viewer.read('diagnostics.open=true');
    await capture(viewer,'diagnostics');
    console.log('Guest measurements',await viewer.read('[journalStats.textContent,cacheStats.textContent,windowMs.textContent]'));
    await host.click('leaveRoomBtn');
    await waitFor(()=>viewer.read('localVideo.paused && !localPlayback.hidden'));
    await viewer.click('localPlayback');
    await waitFor(()=>viewer.read("!localVideo.paused && playerStatus.textContent.includes('Local playback')"));
    assert.deepEqual(errors,[]);
    console.log('Verified desktop, phone viewport, invitation paste, drop, chat, local volume, rate, measurements and hostless play');
}
main().catch(error=>{console.error(error,errors.slice(0,3));process.exitCode=1})
    .finally(async()=>{for (const p of tabs)await p.close()});
