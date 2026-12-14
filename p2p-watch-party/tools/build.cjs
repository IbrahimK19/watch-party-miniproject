const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const out = path.resolve(__dirname, '../dist');
const roots = ['public','server','server.js','package.json','package-lock.json','tools/migrate.cjs'];
for (const root of roots) {
    const entries=fs.statSync(root).isDirectory()
        ? fs.readdirSync(root,{recursive:true}).map(f=>path.join(root,f)) : [root];
    for (const file of entries) {
        if (!fs.statSync(file).isFile()) continue;
        if (/\.c?js$/.test(file)) execFileSync(process.execPath,['--check',file],{stdio:'inherit'});
    }
}
if (fs.existsSync(out)) {
    if (!fs.existsSync(path.join(out,'.watch-build'))) throw Error('dist exists without build marker');
    // Never delete SQLite state. This build only owns its generated program files.
    for (const name of ['public','server']) fs.rmSync(path.join(out,name),{recursive:true,force:true});
}
fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(path.join(out,'.watch-build'),'watch-party');
for (const root of roots) fs.cpSync(root,path.join(out,root),{recursive:true});
console.log('Verified static modules and server syntax. Production tree ready in dist.');
