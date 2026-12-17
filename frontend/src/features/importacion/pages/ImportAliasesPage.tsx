import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, GitMerge, Plus, RefreshCw } from "lucide-react";
import { useApp } from "../../../app/context";
import { Card, EmptyState, ErrorMessage, Field, PageHeader, Stat } from "../../../components/ui";
import { api } from "../../../lib/api/client";
import { dateTime } from "../../../lib/utils/format";
import type { ImportAlias } from "../../../types/next";
import "../../next/next.css";

export default function ImportAliasesPage() {
  const { data, mutate, notify } = useApp();
  const [aliases, setAliases] = useState<ImportAlias[]>([]);
  const [source, setSource] = useState("");
  const [routeId, setRouteId] = useState("");
  const [active, setActive] = useState(true);
  const [motivo, setMotivo] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const load = async () => { setAliases(await api<ImportAlias[]>("/import/aliases")); };
  useEffect(() => {
    let mounted = true;
    api<ImportAlias[]>("/import/aliases").then((rows) => { if (mounted) { setAliases(rows); setError(null); } }).catch((e) => { if (mounted) setError(e); }).finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);
  function edit(item: ImportAlias) { setEditing(item.id); setSource(item.source); setRouteId(item.routeId); setActive(item.active); setMotivo(""); document.getElementById("alias-form")?.scrollIntoView({ behavior: "smooth" }); }
  function reset() { setEditing(null); setSource(""); setRouteId(""); setActive(true); setMotivo(""); }
  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(null);
    try {
      await mutate(editing ? `/import/aliases/${editing}` : "/import/aliases", editing ? "PATCH" : "POST", { source: source.trim(), routeId, motivo: motivo.trim(), ...(editing ? { active } : {}) });
      await load(); reset(); notify("Equivalencia de ruta guardada. Se aplicará en las próximas vistas previas.");
    } catch (e) { setError(e); } finally { setBusy(false); }
  }
  return <div className="stack next-page">
    <Link className="button ghost next-back" to="/importacion"><ArrowLeft size={16}/> Volver a importación</Link>
    <PageHeader eyebrow="EXCEL · CORRESPONDENCIAS" title="Equivalencias de rutas" description="Relaciona los nombres escritos en los archivos con las rutas del sistema. Cada cambio queda auditado." actions={<button className="button secondary" onClick={() => void load().catch(setError)}><RefreshCw size={16}/> Actualizar</button>} />
    <ErrorMessage error={error} />
    <div className="next-kpi-grid"><Stat label="Equivalencias registradas" value={aliases.length} icon={<GitMerge size={19}/>} /><Stat label="Activas" value={aliases.filter((item) => item.active).length} /><Stat label="Rutas cubiertas" value={new Set(aliases.filter((item) => item.active).map((item) => item.routeId)).size} /></div>
    <Card title="Nombres conocidos en Excel" subtitle="Una equivalencia activa se usa automáticamente al validar un archivo nuevo.">{loading ? <p role="status">Cargando equivalencias…</p> : aliases.length ? <div className="table-wrap"><table className="data-table next-table"><thead><tr><th>Texto en Excel</th><th>Ruta del sistema</th><th>Estado</th><th>Actualizado</th><th>Acción</th></tr></thead><tbody>{aliases.map((item) => <tr key={item.id}><td><strong>{item.source}</strong></td><td>{data.routes.find((route) => route.id === item.routeId)?.name || "Ruta no disponible"}</td><td><span className={`badge ${item.active ? "verde" : "gris"}`}>{item.active ? "Activa" : "Inactiva"}</span></td><td>{dateTime(item.updatedAt)}</td><td><button className="button secondary" onClick={() => edit(item)}>Editar</button></td></tr>)}</tbody></table></div> : <EmptyState title="Todavía no hay equivalencias" description="Añade una cuando el archivo use un nombre de ruta diferente al catálogo." />}</Card>
    <Card title={editing ? "Editar equivalencia" : "Nueva equivalencia"} subtitle="Puedes corregir una equivalencia; los lotes anteriores conservan su validación original."><form id="alias-form" className="stack" onSubmit={(e) => void save(e)}><div className="next-form-grid"><Field label="Nombre en el Excel"><input required maxLength={150} value={source} onChange={(e) => setSource(e.target.value)} placeholder="Ej. UIO–IPI"/></Field><Field label="Ruta del sistema"><select required value={routeId} onChange={(e) => setRouteId(e.target.value)}><option value="">Selecciona una ruta</option>{data.routes.filter((item) => item.active !== false).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field><Field label="Motivo"><input required minLength={5} maxLength={1000} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Por qué corresponde a esta ruta"/></Field>{editing && <label className="next-check"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)}/> Equivalencia activa</label>}</div><div className="form-actions"><button className="button primary" disabled={busy || !routeId || motivo.trim().length < 5}><Plus size={16}/>{editing ? "Guardar cambio" : "Agregar equivalencia"}</button>{editing && <button type="button" className="button secondary" onClick={reset}>Cancelar edición</button>}</div></form></Card>
    <p className="next-note">Al validar un archivo, puedes corregir el mapeo de ese lote sin cambiar esta equivalencia. Los archivos originales no se modifican.</p>
  </div>;
}
