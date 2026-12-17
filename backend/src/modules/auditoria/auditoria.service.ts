import { Inject, Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { StoreService } from "../../database/store.service";
import { AppState, User } from "../../domain/types";
import { requirePermission } from "../../common/permissions/permissions.service";
export function audit(
  state: AppState,
  user: User,
  action: string,
  detail: string,
) {
  state.audit.push({
    id: randomUUID(),
    at: new Date().toISOString(),
    userName: user.name,
    action,
    detail,
  });
}
@Injectable()
export class AuditoriaService {
  constructor(@Inject(StoreService) private readonly store: StoreService) {}
  forUser(state: AppState, user: User) {
    requirePermission(user, "auditoria:leer");
    const visible = state.audit;
    return [...visible]
      .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
      .slice(-200)
      .reverse();
  }
  async list(user: User) {
    return this.forUser(await this.store.repository.read(), user);
  }
}
