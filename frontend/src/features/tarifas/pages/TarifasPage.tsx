import { useCallback, useEffect, useState, type FormEvent } from "react";
import { BadgeDollarSign, FileCheck2, Plus, RefreshCw } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { CountrySelect, type CountryScope } from "../../reportes/components/CountrySelect";
import { accountingCountry, rememberCountry } from "../../contabilidad/country";
import { useApp } from "../../../app/context";
import { Card, EmptyState, ErrorMessage, Field, PageHeader, Stat } from "../../../components/ui";
import { api } from "../../../lib/api/client";
import { dateOnly, money } from "../../../lib/utils/format";
import type { Currency, DocumentRequirement, RouteRequirements, RouteTariff, TariffOptions } from "../../../types/next";
import "../../next/next.css";

type TariffForm = { routeId: string; companyId: string; currency: Currency; amount: string; effectiveFrom: string; effectiveTo: string; note: string; active: boolean; motivo: string };
const emptyTariff: TariffForm = { routeId: "", companyId: "", currency: "USD", amount: "", effectiveFrom: "", effectiveTo: "", note: "", active: true, motivo: "" };

export default function TarifasPage() {
  const [params, setParams] = useSearchParams();
  const country = accountingCountry(params.get("pais"));
  return <TarifasPorPais key={country} country={country} onChange={(next) => {
    rememberCountry(next); setParams({ pais: next });
  }} />;
}

function TarifasPorPais({ country, onChange }: { country: CountryScope; onChange: (country: CountryScope) => void }) {
  const { can, data, mutate, notify } = useApp();
  const finance = can("contabilidad:leer");
  const routesAllowed = can("rutas:leer");
  const [tariffs, setTariffs] = useState<RouteTariff[]>([]);
  const [options, setOptions] = useState<TariffOptions>({ routes: [], companies: [] });
  const [selectedRoute, setSelectedRoute] = useState("");
  const [requirements, setRequirements] = useState<RouteRequirements | null>(null);
  const [requirementsReason, setRequirementsReason] = useState("");
  const [form, setForm] = useState<TariffForm>(emptyTariff);
  const [editing, setEditing] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const load = useCallback(async () => {
    if (!finance) return;
    const [nextTariffs, nextOptions] = await Promise.all([api<RouteTariff[]>("/routes/tariffs"), api<TariffOptions>("/routes/tariff-options")]);
    setTariffs(nextTariffs); setOptions(nextOptions);
  }, [finance]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    if (!finance) { setLoading(false); return; }
    Promise.all([api<RouteTariff[]>("/routes/tariffs"), api<TariffOptions>("/routes/tariff-options")])
      .then(([rows, catalog]) => { if (active) { setTariffs(rows); setOptions(catalog); setError(null); } })
      .catch((e) => { if (active) setError(e); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [finance]);
  useEffect(() => {
    if (!routesAllowed || !selectedRoute) { setRequirements(null); return; }
    let active = true;
    api<RouteRequirements>(`/routes/${selectedRoute}/requirements`)
      .then((value) => { if (active) { setRequirements(value); setError(null); } })
      .catch((e) => { if (active) setError(e); });
    return () => { active = false; };
  }, [selectedRoute, routesAllowed]);
  const routeName = (id: string) => options.routes.find((item) => item.id === id)?.name || data.routes.find((item) => item.id === id)?.name || id;
  const companyName = (id: string | null) => id ? options.companies.find((item) => item.id === id)?.name || "Empresa inactiva" : "Tarifa general";
  const countryRoutes = data.routes.filter((route) => country === "todos" || route.country === country);
  const tariffRoutes = options.routes.filter((route) => country === "todos" || route.country === country);
  const routeIds = new Set([...countryRoutes, ...tariffRoutes].map((route) => route.id));
  const countryTariffs = tariffs.filter((tariff) => country === "todos" || routeIds.has(tariff.routeId));
  const visible = countryTariffs.filter((item) => `${routeName(item.routeId)} ${companyName(item.companyId)} ${item.currency}`.toLowerCase().includes(query.trim().toLowerCase()));
  const edit = (item: RouteTariff) => { setEditing(item.id); setForm({ routeId: item.routeId, companyId: item.companyId || "", currency: item.currency, amount: String(item.amount), effectiveFrom: item.effectiveFrom.slice(0, 10), effectiveTo: item.effectiveTo?.slice(0, 10) || "", note: item.note, active: item.active, motivo: "" }); document.getElementById("tariff-form")?.scrollIntoView({ behavior: "smooth" }); };
  async function saveTariff(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(null);
    try {
      const body = { routeId: form.routeId, companyId: form.companyId || null, currency: form.currency, amount: Number(form.amount), effectiveFrom: form.effectiveFrom, effectiveTo: form.effectiveTo || null, note: form.note, ...(editing ? { active: form.active, motivo: form.motivo.trim() } : {}) };
      await mutate(editing ? `/routes/tariffs/${editing}` : "/routes/tariffs", editing ? "PATCH" : "POST", body);
      await load(); setEditing(null); setForm(emptyTariff); notify("Tarifa guardada.");
    } catch (e) { setError(e); } finally { setBusy(false); }
  }
  async function saveRequirements(event: FormEvent) {
    event.preventDefault(); if (!selectedRoute || !requirements) return;
    setBusy(true); setError(null);
    try {
      const saved = await mutate<RouteRequirements>(`/routes/${selectedRoute}/requirements`, "PUT", { requiredDocuments: requirements.requiredDocuments.map((item) => ({ entityType: item.entityType, category: item.category.trim() })), active: requirements.active, motivo: requirementsReason.trim() });
      setRequirements(saved); setRequirementsReason(""); notify("Requisitos de ruta actualizados.");
    } catch (e) { setError(e); } finally { setBusy(false); }
  }
  const updateRequirement = (index: number, patch: Partial<DocumentRequirement>) => setRequirements((previous) => previous ? { ...previous, requiredDocuments: previous.requiredDocuments.map((item, i) => i === index ? { ...item, ...patch } : item) } : previous);
  return <div className="stack next-page">
    <PageHeader eyebrow="CONFIGURACIÓN · RUTAS" title="Tarifas y requisitos por ruta" description="Consulta vigencias de tarifas y define los documentos que se exigirán antes del cierre contable." actions={finance && <button className="button secondary" onClick={() => void load().catch(setError)}><RefreshCw size={16}/> Actualizar</button>} />
    <CountrySelect both value={country} onChange={onChange} />
    <ErrorMessage error={error} />
    {finance && <>
      <div className="next-kpi-grid"><Stat label="Tarifas activas" value={countryTariffs.filter((item) => item.active).length} icon={<BadgeDollarSign size={19}/>} /><Stat label="Rutas con tarifa" value={new Set(countryTariffs.filter((item) => item.active).map((item) => item.routeId)).size} /><Stat label="Vencen en 30 días" value={countryTariffs.filter((item) => item.active && item.effectiveTo && Date.parse(item.effectiveTo) >= Date.now() && Date.parse(item.effectiveTo) <= Date.now() + 30 * 86400000).length} /><Stat label="Monedas registradas" value={new Set(countryTariffs.map((item) => item.currency)).size} /></div>
      <Card title="Matriz de tarifas" subtitle="Importes de referencia. No modifican automáticamente el flete de un viaje.">
        <div className="next-toolbar"><Field label="Buscar ruta o empresa"><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar en tarifas"/></Field></div>
        {loading ? <p role="status">Cargando tarifas…</p> : !visible.length ? <EmptyState title="No hay tarifas con este filtro" /> : <div className="table-wrap"><table className="data-table next-table"><thead><tr><th>Ruta</th><th>Empresa</th><th>Importe</th><th>Vigencia</th><th>Estado</th><th>Acción</th></tr></thead><tbody>{visible.map((item) => <tr key={item.id}><td><strong>{routeName(item.routeId)}</strong></td><td>{companyName(item.companyId)}</td><td className="mono">{money(item.amount, item.currency)}</td><td>{dateOnly(item.effectiveFrom)}<small>hasta {item.effectiveTo ? dateOnly(item.effectiveTo) : "sin fin"}</small></td><td><span className={`badge ${item.active ? "verde" : "gris"}`}>{item.active ? "Activa" : "Inactiva"}</span></td><td>{can("contabilidad:editar") ? <button className="button secondary" onClick={() => edit(item)}>Editar</button> : "—"}</td></tr>)}</tbody></table></div>}
      </Card>
      {can("contabilidad:editar") && <Card title={editing ? "Editar tarifa" : "Nueva tarifa"} subtitle="Una misma ruta, empresa y moneda no puede tener períodos activos superpuestos."><form id="tariff-form" className="stack" onSubmit={(e) => void saveTariff(e)}><div className="next-form-grid"><Field label="Ruta"><select required value={form.routeId} onChange={(e) => setForm({ ...form, routeId: e.target.value })}><option value="">Selecciona ruta</option>{tariffRoutes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field><Field label="Empresa"><select value={form.companyId} onChange={(e) => setForm({ ...form, companyId: e.target.value })}><option value="">Tarifa general</option>{options.companies.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field><Field label="Moneda"><select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value as Currency })}><option>USD</option><option>PEN</option><option>COP</option></select></Field><Field label="Importe"><input type="number" required min="0.01" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })}/></Field><Field label="Vigente desde"><input type="date" required value={form.effectiveFrom} onChange={(e) => setForm({ ...form, effectiveFrom: e.target.value })}/></Field><Field label="Vigente hasta"><input type="date" value={form.effectiveTo} onChange={(e) => setForm({ ...form, effectiveTo: e.target.value })}/></Field><Field label="Nota"><input maxLength={1000} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })}/></Field>{editing && <><Field label="Motivo del cambio"><input required minLength={5} maxLength={1000} value={form.motivo} onChange={(e) => setForm({ ...form, motivo: e.target.value })}/></Field><label className="next-check"><input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })}/> Tarifa activa</label></>}</div><div className="form-actions"><button className="button primary" disabled={busy}><Plus size={16}/>{editing ? "Guardar tarifa" : "Crear tarifa"}</button>{editing && <button type="button" className="button secondary" onClick={() => { setEditing(null); setForm(emptyTariff); }}>Cancelar edición</button>}</div></form></Card>}
    </>}
    {routesAllowed && <Card title="Requisitos documentales de ruta" subtitle="Solo se aplican al cierre contable cuando la regla está activa." action={<FileCheck2 size={19}/>}>
      <div className="next-toolbar"><Field label="Ruta a configurar"><select value={selectedRoute} onChange={(e) => setSelectedRoute(e.target.value)}><option value="">Selecciona ruta</option>{countryRoutes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field></div>
      {selectedRoute && requirements?.routeId === selectedRoute && <form className="stack" onSubmit={(e) => void saveRequirements(e)}><label className="next-check"><input type="checkbox" checked={requirements.active} disabled={!can("rutas:editar")} onChange={(e) => setRequirements({ ...requirements, active: e.target.checked })}/> Regla activa para esta ruta</label><div className="next-requirements">{requirements.requiredDocuments.map((item, index) => <div className="next-requirement" key={index}><Field label="Documento de"><select disabled={!can("rutas:editar")} value={item.entityType} onChange={(e) => updateRequirement(index, { entityType: e.target.value as DocumentRequirement["entityType"] })}><option value="TRIP">Viaje</option><option value="VEHICLE">Vehículo</option><option value="DRIVER">Conductor</option></select></Field><Field label="Categoría exacta"><input required disabled={!can("rutas:editar")} maxLength={100} value={item.category} onChange={(e) => updateRequirement(index, { category: e.target.value })}/></Field>{can("rutas:editar") && <button type="button" className="button ghost" onClick={() => setRequirements({ ...requirements, requiredDocuments: requirements.requiredDocuments.filter((_, i) => i !== index) })}>Quitar</button>}</div>)}</div>{can("rutas:editar") && <><button type="button" className="button secondary" disabled={requirements.requiredDocuments.length >= 20} onClick={() => setRequirements({ ...requirements, requiredDocuments: [...requirements.requiredDocuments, { entityType: "TRIP", category: "" }] })}><Plus size={15}/> Agregar documento</button><Field label="Motivo del cambio"><input required minLength={10} maxLength={1000} value={requirementsReason} onChange={(e) => setRequirementsReason(e.target.value)}/></Field><div className="form-actions"><button className="button primary" disabled={busy || requirementsReason.trim().length < 10}>Guardar requisitos</button></div></>}</form>}
      {!selectedRoute && <p className="next-note">Selecciona una ruta para consultar sus requisitos.</p>}
    </Card>}
  </div>;
}
