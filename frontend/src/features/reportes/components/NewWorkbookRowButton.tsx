import { useState } from "react";
import { Plus } from "lucide-react";
import type { RouteCountry } from "@transporte/shared/route-report";
import { useApp } from "../../../app/context";
import { Modal } from "../../../components/ui";
import { CountrySelect, type CountryScope } from "./CountrySelect";
import { WorkbookForm, type Detail } from "./WorkbookForm";

export function WorkbookRowDialog({ initialCountry, onClose, onSaved }: {
  initialCountry?: CountryScope;
  onClose: () => void;
  onSaved?: (row: Detail) => void;
}) {
  const { notify } = useApp();
  const [country, setCountry] = useState<RouteCountry | "">(initialCountry === "todos" ? "" : initialCountry ?? "");
  const [busy, setBusy] = useState(false);
  return <Modal title="Registrar ruta" onClose={() => { if (!busy) onClose(); }}>
    <WorkbookForm key={country} tipo={country === "Perú" ? "PERU" : country === "Colombia" ? "IPIALES" : null}
      detail={null} busy={busy} setBusy={setBusy} onCancel={onClose}
      countrySelector={<CountrySelect value={country} onChange={setCountry} />}
      onSaved={row => {
        notify("Ruta guardada en " + country + ".");
        onClose();
        onSaved?.(row);
      }} />
  </Modal>;
}

export function NewWorkbookRowButton({ country, onSaved }: {
  country?: CountryScope;
  onSaved?: (row: Detail) => void;
}) {
  const { can } = useApp();
  const [open, setOpen] = useState(false);
  if (!can("informes_ruta:leer") || !can("informes_ruta:editar")) return null;
  return <>
    <button type="button" className="button primary" onClick={() => setOpen(true)}>
      <Plus size={17} /> Registrar ruta
    </button>
    {open && <WorkbookRowDialog initialCountry={country} onClose={() => setOpen(false)} onSaved={onSaved} />}
  </>;
}
