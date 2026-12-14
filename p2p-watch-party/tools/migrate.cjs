const {Repository}=require('../server/database');
const path=require('node:path');
const db=new Repository(process.env.WATCH_DB || path.join(__dirname,'../data/rooms.sqlite'));
try {
    console.log('Schema',db.db.pragma('user_version',{simple:true}));
    const state=db.db.pragma('integrity_check',{simple:true});
    if (state!=='ok') throw Error(state);
    console.log('Integrity check passed');
} finally { db.close(); }
