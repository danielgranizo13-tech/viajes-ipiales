import { SetMetadata } from "@nestjs/common";
import type { Permiso as Permission } from "@transporte/shared";

export const PERMISOS_KEY = "requiredPermissions";
export const Permiso = (...permisos: Permission[]) =>
  SetMetadata(PERMISOS_KEY, permisos);
