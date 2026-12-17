import {useEffect,useState,FormEvent} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter} from 'react-router-dom';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '../frontend/src/styles/global.css';
import {AppContext, type AppContextValue} from '../frontend/src/app/context';
import {api} from '../frontend/src/lib/api/client';
import Formulario from '../frontend/src/features/viajes/pages/PublicTripPage';
import Turnos from '../frontend/src/features/viajes/pages/PublicAvailabilityAdminPage';
import Programacion from './Programacion';
import './viajes.css';
const context={user:{role:'ADMIN',name:'Administrador'},can:(p:string)=>['viajes:leer','documentos:leer','documentos:descargar'].includes(p)} as unknown as AppContextValue;
const brand=<div className="brand"><img alt="" className="brand-mark" src="/bearcargo.png"/><span>BearCargo<small>Ipiales</small></span></div>;
function Panel(){
 const [session,setSession]=useState<boolean|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const trips=location.pathname==='/viajes/programacion';
 useEffect(()=>{
  const expired=()=>setSession(false);
  window.addEventListener('session-expired',expired);
  api('/session').then(()=>setSession(true)).catch(expired);
  return ()=>window.removeEventListener('session-expired',expired);
 },[]);
 async function login(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setError('');
  const data=new FormData(e.currentTarget);
  try{await api('/login','POST',Object.fromEntries(data));setSession(true)}catch(err){setError(err instanceof Error && 'status' in err && err.status===503 ? err.message : 'No se pudo iniciar sesión. Revisa tus datos e inténtalo de nuevo.')}finally{setBusy(false)}
 }
 if(session===null)return <main className="public-trip-page">Cargando…</main>;
 if(!session)return <main className="public-trip-page"><form className="public-trip-card stack" onSubmit={login}>{brand}<h1>Administración de viajes</h1><label>Correo electrónico<input type="email" name="username" autoComplete="username" required/></label><label>Contraseña<input type="password" name="password" autoComplete="current-password" required/></label>{error&&<p role="alert">{error}</p>}<button className="button primary" disabled={busy}>{busy?'Ingresando…':'Iniciar sesión'}</button><a className="button secondary" href="/nuevo-viaje">Formulario para conductores</a></form></main>;
 return <AppContext.Provider value={context}><div className="ip-shell"><header>{brand}<nav><a aria-current={!trips?'page':undefined} href="/viajes/registrados">Datos ingresados</a><a aria-current={trips?'page':undefined} href="/viajes/programacion">Programación de viajes</a></nav><a href="/nuevo-viaje" target="_blank" rel="noopener">Formulario público ↗</a><button className="button secondary" onClick={async()=>{try{await api('/logout','POST');setSession(false)}catch{alert('No se pudo cerrar la sesión. Intenta de nuevo.')}}}>Salir</button></header><main>{trips?<Programacion/>:<Turnos/>}</main></div></AppContext.Provider>;
}
createRoot(document.getElementById('root')!).render(<BrowserRouter>{location.pathname==='/nuevo-viaje'?<Formulario/>:<Panel/>}</BrowserRouter>);
