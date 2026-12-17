import { Navigate, useLocation, useParams } from "react-router-dom";

/** Bookmarks of the former liquidation page open the same trip in Accounting. */
export default function LiquidacionPage() {
  const { id } = useParams();
  const { search, hash } = useLocation();
  const params = new URLSearchParams(search);
  if (id) params.set("viaje", id);
  return <Navigate replace to={{ pathname: "/contabilidad", search: params.toString(), hash }} />;
}
