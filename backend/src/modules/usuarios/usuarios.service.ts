import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { StoreService } from "../../database/store.service";
import { User, Role } from "../../domain/types";

import { requirePermission } from "../../common/permissions/permissions.service";

import { audit } from "../auditoria/auditoria.service";
import { hashPassword } from "../auth/password";
import { publicUser } from "../auth/auth.service";

import { userSchema } from "./dto/create-usuario.dto";

@Injectable()
export class UsuariosService {
  constructor(@Inject(StoreService) private readonly store: StoreService) {}
  async list(user: User) {
    requirePermission(user, "usuarios:leer");
    return (await this.store.repository.read()).users.map((entry) => ({
      ...publicUser(entry),
      active: entry.active,
    }));
  }
  async createUser(user: User, input: z.infer<typeof userSchema>) {
    requirePermission(user, "usuarios:crear");
    const passwordHash = await hashPassword(input.password);
    return this.store.repository.mutate((state) => {
      if (state.users.some((u) => u.email === input.email))
        throw new ConflictException("Ya existe una cuenta con este correo.");
      const created = {
        id: randomUUID(),
        name: input.name,
        email: input.email,
        role: input.role,
        passwordHash,
        active: true,
        lastLoginAt: null,
      };
      state.users.push(created);
      audit(state, user, "USUARIO_CREADO", `${created.email}: ${created.role}`);
      return publicUser(created);
    });
  }
  async updateUser(
    user: User,
    id: string,
    input: { name?: string; role?: Role; active?: boolean },
  ) {
    requirePermission(user, "usuarios:editar");
    return this.store.repository.mutate((state) => {
      const target = state.users.find((u) => u.id === id);
      if (!target) throw new NotFoundException("El usuario no existe.");
      const updated = { ...target, ...input };
      if (
        target.role === "ADMIN" &&
        target.active &&
        (!updated.active || updated.role !== "ADMIN") &&
        state.users.filter((u) => u.role === "ADMIN" && u.active).length === 1
      )
        throw new ConflictException(
          "Debe permanecer al menos un administrador activo.",
        );
      Object.assign(target, input);
      audit(
        state,
        user,
        "USUARIO_ACTUALIZADO",
        `${target.email}: ${JSON.stringify(input)}`,
      );
      return { ...publicUser(target), active: target.active };
    });
  }
}
