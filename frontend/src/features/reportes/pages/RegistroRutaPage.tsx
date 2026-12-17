import { useState } from "react";
import { Link } from "react-router-dom";
import type { RouteCountry, RouteReportFields } from "@transporte/shared/route-report";
import { useApp } from "../../../app/context";
import { Card, PageHeader } from "../../../components/ui";
import { CountrySelect } from "../components/CountrySelect";
import { WorkbookForm, type Detail } from "../components/WorkbookForm";

export default function RegistroRutaPage() {
  const { user, notify } = useApp();
  const [country, setCountry] = useState<RouteCountry | "">("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<Detail | null>(null);
  const [drafts, setDrafts] = useState<Partial<Record<RouteCountry, RouteReportFields>>>({});
  const [entry, setEntry] = useState(0);
  return <div className="stack">
    <PageHeader title={"Hola, " + user.name.split(" ")[0]} description="Elige el país y completa los datos de su plantilla."
      actions={<Link className="button secondary" to={"/reportes/rutas" + (country ? "?pais=" + encodeURIComponent(country) : "")}>Consultar registros y descargar Excel</Link>} />
    <Card title="Registrar ruta">
      <WorkbookForm key={country + entry} tipo={country === "Perú" ? "PERU" : country === "Colombia" ? "IPIALES" : null}
        draft={country ? drafts[country] : undefined}
        onDraftChange={fields => { if (country) setDrafts(previous => ({ ...previous, [country]: fields })); }}
        detail={null} busy={busy} setBusy={setBusy}
        countrySelector={<CountrySelect value={country} onChange={next => { setCountry(next); setSaved(null); }} />}
        onSaved={row => { setDrafts(previous => ({ ...previous, [country]: undefined })); setSaved(row); setEntry(n => n + 1); notify("Ruta guardada en " + country + "."); }} />
    </Card>
    {saved && <div role="status" className="info-note">Ruta guardada en {country}.{" "}
      <Link className="text-link" to={"/reportes/rutas?" + new URLSearchParams({ pais: country, viaje: saved.id })}>Ver registro</Link>
    </div>}
  </div>;
}
