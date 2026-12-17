import { ForbiddenException, Injectable } from "@nestjs/common";
import {
  can,
  permisosPermitidosPorRol,
  permisosPorRol,
  type Permiso,
  type Role,
} from "@transporte/shared";
import type { AppState, User } from "../../domain/types";

export function resolvePermissions(state: AppState, role: Role): Permiso[] {
  const configured =
    state.rolePermissions.find((entry) => entry.role === role)?.permisos ??
    permisosPorRol[role];
  const allowed = permisosPermitidosPorRol[role];
  return [...new Set(configured)].filter((permission) =>
    allowed.includes(permission),
  );
}

export function requirePermission(user: User, permission: Permiso): void {
  if (!can(user.permisos, permission)) {
    throw new ForbiddenException(
      "Tu cuenta no tiene permiso para realizar esta acción.",
    );
  }
}

@Injectable()
export class PermissionsService {
  require(user: User, permission: Permiso): void {
    requirePermission(user, permission);
  }
  can(user: User, permission: Permiso): boolean {
    return can(user.permisos, permission);
  }
}
