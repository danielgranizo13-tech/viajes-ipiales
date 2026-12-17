const test=require('node:test'), assert=require('node:assert/strict'),crypto=require('node:crypto');
test('accepts the existing 15-character admin secret without replacing it',async t=>{
 const app=require('express')(),key='synthetic-qa-secret-15';require('./session.cjs')(app,key,'admin@bearcargo.local');const srv=app.listen(0,'127.0.0.1');await new Promise(r=>srv.once('listening',r));t.after(()=>srv.close());const url='http://127.0.0.1:'+srv.address().port;
 const r=await fetch(url+'/api/login',{method:'POST',headers:{'content-type':'application/json',origin:url},body:JSON.stringify({username:'admin@bearcargo.local',password:key})});assert.equal(r.status,200);
});
test('private access, origin, logout and secure cookie',async t=>{
 const app=require('express')(); const key=crypto.randomBytes(30).toString('hex');const admin=require('./session.cjs')(app,key);app.get('/private',admin,(q,s)=>s.json({ok:true}));const srv=app.listen(0,'127.0.0.1');await new Promise(r=>srv.once('listening',r));t.after(()=>srv.close());const url='http://127.0.0.1:'+srv.address().port;
 const login=(password,origin=url,username='admin@bearcargo.local')=>fetch(url+'/api/login',{method:'POST',headers:{'content-type':'application/json',origin},body:JSON.stringify({username,password})});
 assert.equal((await login(key,url,'admin')).status,401);
 assert.equal((await fetch(url+'/private')).status,401);assert.equal((await login(key,'https://other.invalid')).status,403);assert.equal((await login('wrong')).status,401);const res=await login(key);assert.equal(res.status,200);const value=res.headers.get('set-cookie');assert.ok(value.includes('HttpOnly')&&value.includes('SameSite=Strict')&&value.includes('Secure'));const headers={cookie:value.split(';')[0]};assert.equal((await fetch(url+'/private',{headers})).status,200);await fetch(url+'/api/logout',{headers,method:'POST'});assert.equal((await fetch(url+'/private',{headers})).status,401);
});