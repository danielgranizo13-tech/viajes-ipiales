import { useState } from "react";
import { Download } from "lucide-react";
import type { RouteCountry } from "@transporte/shared/route-report";
import { useApp } from "../../../app/context";
import { downloadAuthorized } from "../../../lib/api/client";

type Scope = RouteCountry | "todos";
export function RouteExcelButton({ initial = "todos", source = "rutas", onError }: {
  initial?: Scope;
  source?: "rutas" | "contabilidad" | "transportistas";
  onError: (cause: unknown) => void;
}) {
  const { can } = useApp();
  const [scope, setScope] = useState<Scope>(initial);
  const [busy, setBusy] = useState(false);
  if (!can(source === "contabilidad" ? "reportes:exportar" : "informes_ruta:exportar")) return null;
  const label = scope === "todos" ? "Ambos países" : scope;
  async function download() {
    setBusy(true);
    onError(null);
    const country = encodeURIComponent(scope);
    const path = source === "contabilidad" ? "/reports/accounting/excel" + (scope === "todos" ? "" : `?country=${country}`)
      : source === "transportistas" ? `/reports/routes/carriers/excel?country=${country}`
      : `/reports/routes/excel?tipo=${scope === "Colombia" ? "IPIALES" : scope === "Perú" ? "PERU" : "todos"}`;
    try {
      const sample = source === "rutas" && can("informes_ruta:exportar");
      const filename = sample ? (scope === "Colombia" ? "Ipiales" : scope === "Perú" ? "Perú" : "Colombia y Perú") : `${source} - ${label}`;
      await downloadAuthorized(path, filename + ".xlsx");
    } catch (cause) { onError(cause); }
    finally { setBusy(false); }
  }
  return <div className="form-actions">
    <label className="field"><span>País del Excel</span><select aria-label="País del Excel" value={scope} disabled={busy}
      onChange={(event) => setScope(event.target.value as Scope)}>
      <option value="todos">Ambos países</option><option value="Colombia">{source === "rutas" ? "Colombia (Ipiales)" : "Colombia"}</option><option>Perú</option>
    </select></label>
    <button type="button" className="button primary" disabled={busy} onClick={download}>
      <Download size={17} />{busy ? "Descargando…" : "Descargar Excel"}
    </button>
  </div>;
}
