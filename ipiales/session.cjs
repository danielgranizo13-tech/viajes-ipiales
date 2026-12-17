const crypto=require('node:crypto');
const express=require('express');
const digest=value=>crypto.createHash('sha256').update(value).digest();
module.exports=function configure(app,password,email=process.env.ADMIN_EMAIL ?? 'admin@bearcargo.local'){
 const account=email.trim().toLowerCase();
 const expected=password?.length>=12 && account ? digest(password) : null;
 const sessions=new Map(),hits=new Map(),duration=8*3600000;
 const cookie='__Host-ipiales';
 const key=req=>req.headers.cookie?.split(/;\s*/).find(v=>v.startsWith(cookie+'='))?.slice(cookie.length+1);
 const deny=res=>res.status(401).json({message:'Inicia sesión para continuar.'});
 function admin(req,res,next){if((sessions.get(key(req))||0)>Date.now())return next();return deny(res)}
 setInterval(()=>{const now=Date.now();for(const [k,v] of sessions)if(v<=now)sessions.delete(k);for(const [k,v] of hits)if(v.until<=now)hits.delete(k)},60000).unref();
 app.use('/api',(req,res,next)=>{
  res.set('Cache-Control','no-store');
  if(req.method!=='GET' && req.headers.origin && !['https://'+req.headers.host,'http://127.0.0.1:'+req.socket.localPort,'http://localhost:'+req.socket.localPort].includes(req.headers.origin))return res.sendStatus(403);
  const group=req.path==='/login'?'login':req.method==='POST'&&req.path.startsWith('/public/availability')&&!req.path.endsWith('/assign')&&!req.path.endsWith('/complete')&&!req.path.endsWith('/review')?'submit':'read';
  const id=group+':'+req.ip,now=Date.now();let hit=hits.get(id);
  if(!hit||hit.until<=now){hit={until:now+60000,count:0};hits.set(id,hit)}
  if(++hit.count>({login:8,submit:30,read:900})[group])return res.status(429).json({message:'Demasiadas solicitudes. Intenta de nuevo en un minuto.'});
  next();
 },express.json({limit:'24kb'}));
 app.post('/api/login',(req,res)=>{
  const {username,password}=req.body||{};
  if(!expected)return res.status(503).json({message:'Acceso administrativo temporalmente deshabilitado.'});
  if(typeof password!=='string'||!crypto.timingSafeEqual(digest(password),expected)||typeof username!=='string'||username.trim().toLowerCase()!==account)return deny(res);
  sessions.delete(key(req));const sid=crypto.randomBytes(32).toString('hex');sessions.set(sid,Date.now()+duration);
  res.cookie(cookie,sid,{httpOnly:true,secure:true,path:'/',sameSite:'strict',maxAge:duration}).json({ok:true});
 });
 app.get('/api/session',admin,(req,res)=>res.json({ok:true}));
 app.post('/api/logout',(req,res)=>{sessions.delete(key(req));res.clearCookie(cookie,{secure:true,httpOnly:true,path:'/',sameSite:'strict'}).sendStatus(204)});
 return admin;
};