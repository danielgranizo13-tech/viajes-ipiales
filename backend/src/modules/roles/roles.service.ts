import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  ROLES,
  permisosPermitidosPorRol,
  type Permiso,
  type Role,
} from "@transporte/shared";
import { StoreService } from "../../database/store.service";
import type { User } from "../../domain/types";
import {
  requirePermission,
  resolvePermissions,
} from "../../common/permissions/permissions.service";
import { audit } from "../auditoria/auditoria.service";
import type { UpdatePermisosDto } from "./dto/update-permisos.dto";

const requiredAdmin: Permiso[] = [
  "roles:leer",
  "roles:editar",
  "usuarios:leer",
  "usuarios:crear",
  "usuarios:editar",
  "auditoria:leer",
];
@Injectable()
export class RolesService {
  constructor(@Inject(StoreService) private readonly store: StoreService) {}
  private role(id: string): Role {
    if (!ROLES.includes(id as Role))
      throw new NotFoundException("El rol no existe.");
    return id as Role;
  }
  async list(user: User) {
    requirePermission(user, "roles:leer");
    const state = await this.store.repository.read();
    return ROLES.map((role) => ({
      role,
      permisos: resolvePermissions(state, role),
      updatedAt:
        state.rolePermissions.find((entry) => entry.role === role)?.updatedAt ??
        null,
      updatedBy:
        state.rolePermissions.find((entry) => entry.role === role)?.updatedBy ??
        null,
    }));
  }
  async get(user: User, id: string) {
    const role = this.role(id);
    return (await this.list(user)).find((entry) => entry.role === role)!;
  }
  async update(user: User, id: string, input: UpdatePermisosDto) {
    requirePermission(user, "roles:editar");
    const role = this.role(id);
    const next = [...new Set(input.permisos)];
    if (
      next.some(
        (permission) => !permisosPermitidosPorRol[role].includes(permission),
      )
    ) {
      throw new BadRequestException(
        "El permiso solicitado supera el alcance de privacidad permitido para este rol.",
      );
    }
    if (
      role === "ADMIN" &&
      requiredAdmin.some((permission) => !next.includes(permission))
    ) {
      throw new BadRequestException(
        "El administrador debe conservar la gestión de usuarios, roles y auditoría.",
      );
    }
    return this.store.repository.mutate((state) => {
      const before = resolvePermissions(state, role);
      const record = {
        role,
        permisos: next,
        updatedAt: new Date().toISOString(),
        updatedBy: user.id,
      };
      state.rolePermissions = [
        ...state.rolePermissions.filter((entry) => entry.role !== role),
        record,
      ];
      audit(
        state,
        user,
        "PERMISOS_ROL_ACTUALIZADOS",
        JSON.stringify({
          role,
          motivo: input.motivo,
          antes: before,
          despues: next,
        }),
      );
      return record;
    });
  }
}
