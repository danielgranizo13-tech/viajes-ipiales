import type {
  Company,
  Driver,
  Permiso,
  Route,
  Trailer,
  Vehicle,
} from "../../types";

export type Catalog =
  "vehiculos" | "conductores" | "rutas" | "empresas" | "arrastres";
export type CatalogEntity = Company | Driver | Route | Trailer | Vehicle;
export const catalogs: Record<
  Catalog,
  {
    label: string;
    singular: string;
    newLabel: string;
    endpoint: string;
    read: Permiso;
    create: Permiso;
    edit: Permiso;
  }
> = {
  vehiculos: {
    label: "Vehículos",
    singular: "vehículo",
    newLabel: "Nuevo vehículo",
    endpoint: "/vehicles",
    read: "vehiculos:leer",
    create: "vehiculos:crear",
    edit: "vehiculos:editar",
  },
  conductores: {
    label: "Conductores",
    singular: "conductor",
    newLabel: "Nuevo conductor",
    endpoint: "/drivers",
    read: "conductores:leer",
    create: "conductores:crear",
    edit: "conductores:editar",
  },
  rutas: {
    label: "Rutas",
    singular: "ruta",
    newLabel: "Nueva ruta",
    endpoint: "/routes",
    read: "rutas:leer",
    create: "rutas:crear",
    edit: "rutas:editar",
  },
  empresas: {
    label: "Empresas",
    singular: "empresa",
    newLabel: "Nueva empresa",
    endpoint: "/companies",
    read: "empresas:leer",
    create: "empresas:crear",
    edit: "empresas:editar",
  },
  arrastres: {
    label: "Arrastres",
    singular: "arrastre",
    newLabel: "Nuevo arrastre",
    endpoint: "/trailers",
    read: "arrastres:leer",
    create: "arrastres:crear",
    edit: "arrastres:editar",
  },
};
export const entityName = (item: CatalogEntity) =>
  "plate" in item ? item.plate : item.name;
export const normalized = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
