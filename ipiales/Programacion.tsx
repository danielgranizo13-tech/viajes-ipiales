import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../frontend/src/lib/api/client';
import { Card, EmptyState, ErrorMessage, Field, Modal, PageHeader, StageBadge } from '../frontend/src/components/ui';
import { dateTime, stageLabels, stageList } from '../frontend/src/lib/utils/format';

type Stage = typeof stageList[number];
type Trip = {
  id: number; code: string; plate: string; driver: string; route: string;
  client: string; cargo: string; departureAt: string; stage: Stage;
};
type Detail = Trip & { events: { stage: Stage; note: string; at: string }[] };
const fields = [
  ['plate', 'Placa', 24], ['driver', 'Conductor', 150], ['route', 'Ruta', 250],
  ['client', 'Cliente', 150], ['cargo', 'Carga', 500],
] as const;

export default function Programacion() {
  const [rows, setRows] = useState<Trip[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [dialog, setDialog] = useState<Detail | 'new' | null>(null);
  const [query, setQuery] = useState('');
  const [stage, setStage] = useState('');
  const [route, setRoute] = useState('');
  const [page, setPage] = useState(1);
  const trip = dialog === 'new' ? null : dialog;
  const next = trip && stageList[stageList.indexOf(trip.stage) + 1];

  useEffect(() => {
    let active = true;
    api<Trip[]>('/trips').then(data => { if (active) setRows(data); })
      .catch(e => { if (active) setError(e); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try { await action(); } catch (e) { setError(e); } finally { setBusy(false); }
  }
  function close() {
    if (!busy) { setDialog(null); setError(null); }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = Object.fromEntries(new FormData(e.currentTarget));
    run(async () => {
      const saved = trip
        ? await api<Detail>(`/trips/${trip.id}/events`, 'POST', { stage: next, note: data.note })
        : await api<Detail>('/trips', 'POST', { ...data, departureAt: `${data.departureAt}:00-05:00` });
      setRows(old => [saved, ...old.filter(row => row.id !== saved.id)]
        .sort((a, b) => b.departureAt.localeCompare(a.departureAt) || b.id - a.id));
      setDialog(saved);
      if (!trip) { setQuery(''); setStage(''); setRoute(''); setPage(1); }
    });
  }

  const search = query.trim().toLowerCase();
  const filtered = rows.filter(t => (!stage || t.stage === stage) && (!route || t.route === route) &&
    [t.code, t.plate, t.driver, t.route, t.client, t.cargo].join(' ').toLowerCase().includes(search));
  const pages = Math.max(1, Math.ceil(filtered.length / 8));
  const current = Math.min(page, pages);
  return <div className="stack ops-page">
    <PageHeader eyebrow="PLANIFICACIÓN DE OPERACIONES" title="Programación de viajes"
      actions={<button className="button primary" disabled={busy} onClick={() => { setError(null); setDialog('new'); }}>Nuevo viaje</button>} />
    <Card>
      <div className="ops-filter-grid ops-three-filters" onChange={() => setPage(1)}>
        <Field label="Buscar viaje"><input type="search" placeholder="Código, placa, cliente o conductor" value={query} onChange={e => setQuery(e.target.value)} /></Field>
        <Field label="Estado"><select value={stage} onChange={e => setStage(e.target.value)}>
          <option value="">Todos los estados</option>
          {stageList.map(s => <option key={s} value={s}>{stageLabels[s]}</option>)}
        </select></Field>
        <Field label="Ruta"><select value={route} onChange={e => setRoute(e.target.value)}>
          <option value="">Todas las rutas</option>
          {[...new Set(rows.map(t => t.route))].sort().map(r => <option key={r} value={r}>{r}</option>)}
        </select></Field>
      </div>
    </Card>
    {!dialog && <ErrorMessage error={error} />}
    <Card title="Viajes" subtitle={busy && !dialog ? 'Cargando…' : `${filtered.length} registros`}
      action={<button className="button secondary" disabled={busy} onClick={() => run(async () => setRows(await api<Trip[]>('/trips')))}>Actualizar</button>}>
      {!filtered.length ? (!busy && !error ? <EmptyState title="No hay viajes para mostrar" description={rows.length ? 'Ajusta los filtros.' : 'Programa el primer viaje con Nuevo viaje.'} /> : null) : <>
        <div className="table-wrap"><table className="data-table ops-trips-table">
          <thead><tr>{['Viaje / cliente', 'Ruta', 'Vehículo / conductor', 'Salida', 'Estado', 'Detalle'].map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>{filtered.slice((current - 1) * 8, current * 8).map(t => <tr key={t.id}>
            <td><strong>{t.code}</strong><span className="ops-cell-note">{t.client}</span></td>
            <td>{t.route}</td><td>{t.plate}<span className="ops-cell-note">{t.driver}</span></td>
            <td>{dateTime(t.departureAt)}</td><td><StageBadge stage={t.stage} /></td>
            <td><button className="ops-text-button" disabled={busy} aria-label={`Ver viaje ${t.code}`} onClick={() => run(async () => setDialog(await api<Detail>(`/trips/${t.id}`)))}>Ver viaje</button></td>
          </tr>)}</tbody>
        </table></div>
        <div className="ops-pagination">
          <button className="button secondary" disabled={current === 1} onClick={() => setPage(current - 1)}>Anterior</button>
          <span>{current} / {pages}</span>
          <button className="button secondary" disabled={current === pages} onClick={() => setPage(current + 1)}>Siguiente</button>
        </div>
      </>}
    </Card>
    {dialog && <Modal title={trip ? `Viaje ${trip.code}` : 'Nuevo viaje'} onClose={close}>
      <ErrorMessage error={error} />
      {trip ? <div className="stack">
        <StageBadge stage={trip.stage} />
        <dl>{fields.map(([key, label]) => <div key={key}><dt className="muted small">{label}</dt><dd>{trip[key]}</dd></div>)}
          <dt className="muted small">Salida programada</dt><dd>{dateTime(trip.departureAt)}</dd>
        </dl>
        <h3>Historial</h3>
        <ol>{trip.events.map(item => <li key={item.stage}><strong>{stageLabels[item.stage]}</strong> · {dateTime(item.at)}<p>{item.note}</p></li>)}</ol>
        {next && <form className="stack" key={next} onSubmit={submit}>
          <Field label="Nota de seguimiento"><textarea required name="note" maxLength={1000} /></Field>
          <button className="button primary" disabled={busy}>{next === 'DISPONIBLE' ? 'Finalizar viaje' : `Avanzar a: ${stageLabels[next]}`}</button>
        </form>}
      </div> : <form className="stack" onSubmit={submit}>
        {fields.map(([name, label, max]) => <Field label={label} key={name}><input name={name} required maxLength={max} /></Field>)}
        <Field label="Salida programada (hora de Ipiales)"><input type="datetime-local" name="departureAt" required /></Field>
        <button className="button primary" disabled={busy}>Programar viaje</button>
      </form>}
    </Modal>}
  </div>;
}
