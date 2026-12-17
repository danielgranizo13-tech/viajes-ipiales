const test=require('node:test'),assert=require('node:assert/strict');
test('invalid password blocks only admin',async t=>{
 const app=require('express')();const admin=require('./session.cjs')(app,'','admin@bearcargo.local');app.get('/private',admin,(q,s)=>s.sendStatus(200));const srv=app.listen(0,'127.0.0.1');await new Promise(r=>srv.once('listening',r));t.after(()=>srv.close());const url='http://127.0.0.1:'+srv.address().port;
 assert.equal((await fetch(url+'/api/login',{method:'POST'})).status,503);
 assert.equal((await fetch(url+'/private')).status,401);
});