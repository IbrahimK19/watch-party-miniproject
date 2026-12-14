// Generate full-length movies, then pad the remaining fraction with a valid free box.
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync}=require('node:child_process');
const root=process.env.MP4_FIXTURES;
const source=path.join(root,'watch-large.mp4');
for (const mib of (process.env.SCALE_MIB || "100,500,1024,2048").split(",").map(Number)) {
    const size=mib*1024**2, filename=path.join(root,'watch-'+mib+'MiB.mp4');
    if (fs.existsSync(filename)) throw Error('Fixture already exists: '+filename);
    const seconds=Math.floor(179*size/fs.statSync(source).size)-1;
    execFileSync(process.env.FFMPEG_PATH || 'ffmpeg',[
        '-loglevel','error','-stream_loop','10','-i',source,'-t',String(seconds),
        '-c','copy','-movflags','+faststart',filename
    ],{windowsHide:true,stdio:'inherit'});
    const gap=size-fs.statSync(filename).size;
    if (gap<8 || gap>8*1024**2) throw Error('Unexpected padding: '+gap);
    const header=Buffer.alloc(8);
    header.writeUInt32BE(gap);
    header.write('free',4);
    fs.appendFileSync(filename,header);
    fs.truncateSync(filename,size);
    console.log({mib,seconds,gap});
}
