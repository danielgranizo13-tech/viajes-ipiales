const express=require('express'),fs=require('node:fs'),path=require('node:path');
const {DatabaseSync}=require('node:sqlite');
const app=express();
app.disable('x-powered-by');
const live=process.env.NODE_ENV==='production';
const dir=live?(process.env.RAILWAY_VOLUME_MOUNT_PATH||'/tmp/viajes-data'):process.env.TEST_DATA_DIR;
if(!dir)throw Error('Falta directorio de datos');
if(!fs.existsSync(dir))fs.mkdirSync(dir,{recursive:true});
const db=new DatabaseSync(path.join(dir,'viajes.sqlite'));
db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=4000; PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL;');
if(live)app.set('trust proxy',1);
app.use((req,res,next)=>{
 res.set({'Content-Security-Policy':"default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; form-action 'self'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(self), microphone=()','Cross-Origin-Resource-Policy':'same-origin'});
 if(live)res.set('Strict-Transport-Security','max-age=31536000');next();
});
app.get('/api/health',(req,res)=>res.json({service:'viajes-ipiales',ok:db.prepare('select 1 as ok').get().ok===1}));
const admin=require('./session.cjs')(app,process.env.ADMIN_PASSWORD);
app.post('/api/public/availability',(req,res,next)=>{
 const stat=fs.statfsSync(dir);
 if(stat.bavail*stat.bsize<32*1024*1024)return res.status(507).json({message:'Almacenamiento insuficiente. Contacta a administración.'});next();
});
require('./availability.cjs')(app,db,admin);
require('./trips.cjs')(app,db,admin);
app.use('/api',(req,res)=>res.status(404).json({message:'Ruta no disponible.'}));
const site=path.join(__dirname,'site');
app.use(express.static(site,{index:false,redirect:false}));
app.get('/',(req,res)=>res.redirect('/nuevo-viaje'));
app.get(['/nuevo-viaje','/viajes','/viajes/registrados','/viajes/programacion'],(req,res)=>res.sendFile(path.join(site,'index.html')));
app.use((err,req,res,next)=>{
 if(res.headersSent)return next(err);
 if(err.code==='UNIDAD_FUERA_DE_PLANTA')return res.status(400).json({code:err.code,message:err.message});
 const invalid=err.name==='ZodError'||err.name==='MulterError'||err.status===400||err.status===413;
 res.status(invalid?400:500).json({message:invalid?'Verifica los datos y el tamaño de la foto.':'No se pudo completar la solicitud.'});
});
const port=Number(process.env.PORT||8080),host=live?'0.0.0.0':'127.0.0.1';const server=app.listen(port,host,()=>{console.log(`✓ Viajes Ipiales v2 corriendo en http://${host}:${port}`);console.log('Base de datos: SQLite ('+dir+'/viajes.sqlite)');console.log('Frontend compilado con nuevos cambios en formulario');});
process.on('SIGTERM',()=>server.close(()=>db.close()));