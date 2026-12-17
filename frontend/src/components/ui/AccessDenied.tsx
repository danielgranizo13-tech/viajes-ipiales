import { Link } from "react-router-dom";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { Card, PageHeader } from ".";

export default function AccessDenied() {
  return (
    <div className="stack">
      <PageHeader
        eyebrow="Control de acceso"
        title="Acceso restringido"
        description="Tu cuenta no tiene permiso para consultar esta sección."
      />
      <Card>
        <div className="empty-state">
          <ShieldAlert size={36} />
          <h2>Esta sección requiere otra autorización</h2>
          <p>
            Si necesitas acceso para tu trabajo, solicita al administrador que
            revise los permisos de tu perfil.
          </p>
          <Link to="/" className="button primary">
            <ArrowLeft size={17} />
            Volver al inicio
          </Link>
        </div>
      </Card>
    </div>
  );
}
