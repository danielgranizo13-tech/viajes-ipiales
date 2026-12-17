import {
  ConflictException,
  HttpException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { generateSecret, generateURI, verify } from "otplib";
import { configuration } from "../../config/configuration";
import { StoreService } from "../../database/store.service";
import { AppState, StoredUser, User, UserSecurity } from "../../domain/types";
import {
  requirePermission,
  resolvePermissions,
} from "../../common/permissions/permissions.service";
import { audit } from "../auditoria/auditoria.service";
import { hashPassword, verifyPassword } from "./password";
import { SecretVaultService } from "./secret-vault.service";

export const publicUser = (user: StoredUser): User => ({
  id: user.id,
  name: user.name,
  email: user.email,
  role: user.role,
  lastLoginAt: user.lastLoginAt ?? null,
});
const digest = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const now = () => new Date().toISOString();
const freshToken = () => randomBytes(32).toString("base64url");
const isFuture = (date: string) =>
  Number.isFinite(Date.parse(date)) && Date.parse(date) > Date.now();

@Injectable()
export class AuthService {
  private readonly attempts = new Map<
    string,
    { count: number; until: number }
  >();
  private readonly fakeHash = hashPassword(randomBytes(32).toString("hex"));
  private readonly sessionTtlHours = configuration().sessionTtlHours;
  constructor(
    @Inject(StoreService) private readonly store: StoreService,
    @Inject(SecretVaultService) private readonly vault: SecretVaultService,
  ) {}

  private limit(keys: string[], max = 10) {
    const time = Date.now();
    for (const [key, entry] of this.attempts)
      if (entry.until <= time) this.attempts.delete(key);
    if (
      keys.some(
        (key) =>
          (this.attempts.get(key)?.count ?? 0) >=
          (key.startsWith("ip:") ? 30 : max),
      )
    ) {
      throw new HttpException(
        "Demasiados intentos. Espera 15 minutos e inténtalo nuevamente.",
        429,
      );
    }
    for (const key of keys) {
      const entry = this.attempts.get(key) ?? {
        count: 0,
        until: time + 900000,
      };
      entry.count++;
      this.attempts.set(key, entry);
    }
  }

  private session(state: AppState, user: StoredUser, ip: string) {
    const token = freshToken();
    state.authSessions.push({
      id: randomUUID(),
      userId: user.id,
      tokenHash: digest(token),
      createdAt: now(),
      expiresAt: new Date(
        Date.now() + this.sessionTtlHours * 3600000,
      ).toISOString(),
      revokedAt: null,
      ip,
    });
    user.lastLoginAt = now();
    audit(state, user, "LOGIN_SUCCESS", `Inicio de sesión; IP: ${ip}`);
    return {
      token,
      user: {
        ...publicUser(user),
        permisos: resolvePermissions(state, user.role),
      },
    };
  }

  private revokeUser(state: AppState, userId: string) {
    const at = now();
    for (const session of state.authSessions)
      if (session.userId === userId && !session.revokedAt)
        session.revokedAt = at;
    for (const challenge of state.authChallenges)
      if (challenge.userId === userId && !challenge.usedAt)
        challenge.usedAt = at;
  }

  private security(state: AppState, userId: string): UserSecurity {
    let security = state.userSecurity.find((entry) => entry.userId === userId);
    if (!security) {
      security = {
        userId,
        totpSecretEncrypted: null,
        totpPendingSecretEncrypted: null,
        totpPendingExpiresAt: null,
        lastTotpTimeStep: null,
      };
      state.userSecurity.push(security);
    }
    return security;
  }

  private async validTotp(
    security: UserSecurity,
    code: string,
    pending = false,
  ): Promise<boolean> {
    const encrypted = pending
      ? security.totpPendingSecretEncrypted
      : security.totpSecretEncrypted;
    if (!encrypted || !/^\d{6}$/.test(code)) return false;
    const secret = await this.vault.decrypt(encrypted);
    try {
      const result = await verify({
        secret,
        token: code,
        epochTolerance: 30,
        ...(!pending && security.lastTotpTimeStep != null
          ? { afterTimeStep: security.lastTotpTimeStep }
          : {}),
      });
      if (!result.valid || !("timeStep" in result)) return false;
      security.lastTotpTimeStep = result.timeStep;
      return true;
    } catch {
      return false;
    }
  }

  private async passwordUser(
    user: User,
    password: string,
  ): Promise<StoredUser> {
    this.limit([`security:${user.id}`]);
    const found = (await this.store.repository.read()).users.find(
      (entry) => entry.id === user.id && entry.active,
    );
    if (!found || !(await verifyPassword(password, found.passwordHash)))
      throw new UnauthorizedException("La contraseña actual no es correcta.");
    return found;
  }

  private currentUser(state: AppState, observed: StoredUser) {
    const target = state.users.find(
      (entry) =>
        entry.id === observed.id &&
        entry.active &&
        entry.passwordHash === observed.passwordHash,
    );
    if (!target)
      throw new UnauthorizedException(
        "La cuenta cambió. Inicia sesión nuevamente.",
      );
    return target;
  }

  async login(email: string, password: string, ip: string) {
    try {
      this.limit([`ip:${ip}`, `account:${email}`]);
    } catch (error) {
      await this.failedLogin(email, ip, "RATE_LIMIT");
      throw error;
    }
    const state = await this.store.repository.read();
    const user = state.users.find(
      (entry) => entry.email === email && entry.active,
    );
    const valid = await verifyPassword(
      password,
      user?.passwordHash ?? (await this.fakeHash),
    );
    if (!valid || !user) {
      await this.failedLogin(email, ip, "INVALID_CREDENTIALS");
      throw new UnauthorizedException("Correo o contraseña incorrectos.");
    }
    const result = await this.store.repository.mutate((current) => {
      const activeUser = this.currentUser(current, user);
      const security = this.security(current, activeUser.id);
      if (security.totpSecretEncrypted) {
        const challengeToken = freshToken();
        const expiresAt = new Date(Date.now() + 5 * 60000).toISOString();
        current.authChallenges.push({
          id: randomUUID(),
          userId: activeUser.id,
          tokenHash: digest(challengeToken),
          purpose: "TOTP_LOGIN",
          createdAt: now(),
          expiresAt,
          usedAt: null,
          attempts: 0,
        });
        audit(
          current,
          activeUser,
          "LOGIN_TOTP_REQUIRED",
          `Segundo factor pendiente; IP: ${ip}`,
        );
        return { requiresTotp: true as const, challengeToken, expiresAt };
      }
      return this.session(current, activeUser, ip);
    });
    this.attempts.delete(`account:${email}`);
    return result;
  }

  async loginTotp(challengeToken: string, code: string, ip: string) {
    this.limit([`ip:totp:${ip}`]);
    const result = await this.store.repository.mutate(async (state) => {
      const challenge = state.authChallenges.find(
        (entry) =>
          entry.tokenHash === digest(challengeToken) &&
          entry.purpose === "TOTP_LOGIN",
      );
      const user = state.users.find(
        (entry) => entry.id === challenge?.userId && entry.active,
      );
      if (
        !challenge ||
        !user ||
        challenge.usedAt ||
        !isFuture(challenge.expiresAt) ||
        challenge.attempts >= 5
      ) {
        audit(
          state,
          user ?? {
            id: "",
            name: "Verificación pendiente",
            email: "",
            role: "ADMIN",
          },
          "LOGIN_FAILURE",
          `INVALID_OR_EXPIRED_TOTP_CHALLENGE; IP: ${ip}`,
        );
        return null;
      }
      challenge.attempts++;
      if (!(await this.validTotp(this.security(state, user.id), code))) {
        if (challenge.attempts >= 5) challenge.usedAt = now();
        audit(state, user, "LOGIN_FAILURE", `INVALID_TOTP; IP: ${ip}`);
        return null;
      }
      challenge.usedAt = now();
      return this.session(state, user, ip);
    });
    if (!result)
      throw new UnauthorizedException(
        "El código no es válido o la verificación venció. Inicia sesión de nuevo.",
      );
    return result;
  }

  async authenticate(token: string | undefined): Promise<User> {
    if (!token || token.length > 200)
      throw new UnauthorizedException("Inicia sesión para continuar.");
    const state = await this.store.repository.read();
    const session = state.authSessions.find(
      (entry) => entry.tokenHash === digest(token),
    );
    if (!session || session.revokedAt || !isFuture(session.expiresAt))
      throw new UnauthorizedException(
        "La sesión venció. Inicia sesión nuevamente.",
      );
    const user = state.users.find(
      (entry) => entry.id === session.userId && entry.active,
    );
    if (!user) throw new UnauthorizedException("La cuenta no está disponible.");
    return {
      ...publicUser(user),
      permisos: resolvePermissions(state, user.role),
    };
  }

  async logout(token: string) {
    await this.store.repository.mutate((state) => {
      const session = state.authSessions.find(
        (entry) => entry.tokenHash === digest(token) && !entry.revokedAt,
      );
      if (!session) return;
      session.revokedAt = now();
      const user = state.users.find((entry) => entry.id === session.userId);
      if (user) audit(state, user, "LOGOUT", "Cierre de sesión.");
    });
  }

  async securityStatus(user: User, token: string) {
    const state = await this.store.repository.read();
    const security = state.userSecurity.find(
      (entry) => entry.userId === user.id,
    );
    return {
      totpEnabled: Boolean(security?.totpSecretEncrypted),
      pendingSetupExpiresAt:
        security?.totpPendingExpiresAt &&
        isFuture(security.totpPendingExpiresAt)
          ? security.totpPendingExpiresAt
          : null,
      sessions: state.authSessions
        .filter(
          (entry) =>
            entry.userId === user.id &&
            !entry.revokedAt &&
            isFuture(entry.expiresAt),
        )
        .map((entry) => ({
          id: entry.id,
          createdAt: entry.createdAt,
          expiresAt: entry.expiresAt,
          ip: entry.ip,
          current: entry.tokenHash === digest(token),
        })),
    };
  }

  async revokeSession(user: User, id: string) {
    return this.store.repository.mutate((state) => {
      const session = state.authSessions.find(
        (entry) => entry.id === id && entry.userId === user.id,
      );
      if (!session) throw new NotFoundException("La sesión no existe.");
      session.revokedAt = now();
      audit(state, user, "SESSION_REVOKED", `Sesión revocada: ${session.id}`);
      return { message: "Sesión revocada." };
    });
  }

  async changePassword(
    user: User,
    input: { currentPassword: string; newPassword: string; code?: string },
  ) {
    const observed = await this.passwordUser(user, input.currentPassword);
    if (input.currentPassword === input.newPassword)
      throw new ConflictException("La nueva contraseña debe ser diferente.");
    const passwordHash = await hashPassword(input.newPassword);
    await this.store.repository.mutate(async (state) => {
      const target = this.currentUser(state, observed);
      const security = this.security(state, user.id);
      if (
        security.totpSecretEncrypted &&
        !(await this.validTotp(security, input.code ?? ""))
      )
        throw new UnauthorizedException(
          "Se requiere un código de autenticación válido y no utilizado.",
        );
      target.passwordHash = passwordHash;
      security.totpPendingSecretEncrypted = null;
      security.totpPendingExpiresAt = null;
      this.revokeUser(state, user.id);
      audit(
        state,
        user,
        "PASSWORD_CHANGED",
        "Contraseña cambiada; todas las sesiones fueron revocadas.",
      );
    });
    return {
      message: "Contraseña actualizada. Inicia sesión nuevamente.",
      reauthenticate: true,
    };
  }

  async setupTotp(user: User, password: string) {
    const observed = await this.passwordUser(user, password);
    const secret = generateSecret();
    const encrypted = await this.vault.encrypt(secret);
    const expiresAt = new Date(Date.now() + 10 * 60000).toISOString();
    await this.store.repository.mutate((state) => {
      this.currentUser(state, observed);
      const security = this.security(state, user.id);
      if (security.totpSecretEncrypted)
        throw new ConflictException(
          "La autenticación de dos pasos ya está activada.",
        );
      security.totpPendingSecretEncrypted = encrypted;
      security.totpPendingExpiresAt = expiresAt;
      audit(
        state,
        user,
        "TOTP_SETUP_STARTED",
        "Configuración de segundo factor pendiente de confirmación.",
      );
    });
    return {
      secret,
      uri: generateURI({ issuer: "TransporteOps", label: user.email, secret }),
      expiresAt,
    };
  }

  async confirmTotp(user: User, code: string) {
    this.limit([`totp-setup:${user.id}`]);
    await this.store.repository.mutate(async (state) => {
      const security = this.security(state, user.id);
      if (
        !security.totpPendingExpiresAt ||
        !isFuture(security.totpPendingExpiresAt)
      )
        throw new ConflictException(
          "La configuración venció. Inicia otra configuración.",
        );
      if (!(await this.validTotp(security, code, true)))
        throw new UnauthorizedException(
          "El código de autenticación no es válido.",
        );
      security.totpSecretEncrypted = security.totpPendingSecretEncrypted;
      security.totpPendingSecretEncrypted = null;
      security.totpPendingExpiresAt = null;
      this.revokeUser(state, user.id);
      audit(
        state,
        user,
        "TOTP_ENABLED",
        "Segundo factor activado; todas las sesiones fueron revocadas.",
      );
    });
    return {
      message: "Autenticación de dos pasos activada. Inicia sesión nuevamente.",
      reauthenticate: true,
    };
  }

  async cancelTotpSetup(user: User) {
    await this.store.repository.mutate((state) => {
      const security = this.security(state, user.id);
      security.totpPendingSecretEncrypted = null;
      security.totpPendingExpiresAt = null;
      audit(
        state,
        user,
        "TOTP_SETUP_CANCELLED",
        "Configuración pendiente de segundo factor cancelada.",
      );
    });
    return { message: "Configuración cancelada." };
  }

  async disableTotp(user: User, password: string, code: string) {
    const observed = await this.passwordUser(user, password);
    await this.store.repository.mutate(async (state) => {
      this.currentUser(state, observed);
      const security = this.security(state, user.id);
      if (!security.totpSecretEncrypted)
        throw new ConflictException("El segundo factor no está activado.");
      if (!(await this.validTotp(security, code)))
        throw new UnauthorizedException(
          "El código de autenticación no es válido o ya fue utilizado.",
        );
      security.totpSecretEncrypted = null;
      security.totpPendingSecretEncrypted = null;
      security.totpPendingExpiresAt = null;
      security.lastTotpTimeStep = null;
      this.revokeUser(state, user.id);
      audit(
        state,
        user,
        "TOTP_DISABLED",
        "Segundo factor desactivado; todas las sesiones fueron revocadas.",
      );
    });
    return {
      message: "Segundo factor desactivado. Inicia sesión nuevamente.",
      reauthenticate: true,
    };
  }

  async requestRecovery(email: string, ip: string) {
    this.limit([`recovery-ip:${ip}`], 10);
    await this.store.repository.mutate((state) => {
      audit(
        state,
        { id: "", name: email, email, role: "ADMIN" },
        "PASSWORD_RECOVERY_REQUESTED",
        `Solicitud local de recuperación; IP: ${ip}`,
      );
    });
    return {
      message:
        "Si necesitas recuperar el acceso, contacta al administrador para verificar tu identidad y recibir un enlace de un solo uso.",
    };
  }

  async issueRecovery(user: User, id: string, motivo: string) {
    requirePermission(user, "usuarios:editar");
    return this.store.repository.mutate((state) => {
      const target = state.users.find(
        (entry) => entry.id === id && entry.active,
      );
      if (!target) throw new NotFoundException("La cuenta no está disponible.");
      for (const challenge of state.authChallenges)
        if (
          challenge.userId === id &&
          challenge.purpose === "PASSWORD_RESET" &&
          !challenge.usedAt
        )
          challenge.usedAt = now();
      const token = freshToken();
      const expiresAt = new Date(Date.now() + 30 * 60000).toISOString();
      state.authChallenges.push({
        id: randomUUID(),
        userId: id,
        tokenHash: digest(token),
        purpose: "PASSWORD_RESET",
        createdAt: now(),
        expiresAt,
        usedAt: null,
        attempts: 0,
      });
      audit(
        state,
        user,
        "PASSWORD_RECOVERY_ISSUED",
        `Cuenta: ${target.email}. Identidad verificada por administrador. Motivo: ${motivo}`,
      );
      return { recoveryPath: `/recuperar#token=${token}`, expiresAt };
    });
  }

  async resetPassword(token: string, newPassword: string, ip: string) {
    this.limit([`reset-ip:${ip}`], 10);
    const passwordHash = await hashPassword(newPassword);
    const changed = await this.store.repository.mutate((state) => {
      const challenge = state.authChallenges.find(
        (entry) =>
          entry.tokenHash === digest(token) &&
          entry.purpose === "PASSWORD_RESET" &&
          !entry.usedAt,
      );
      const user = state.users.find(
        (entry) => entry.id === challenge?.userId && entry.active,
      );
      if (!challenge || !user || !isFuture(challenge.expiresAt)) return false;
      challenge.usedAt = now();
      user.passwordHash = passwordHash;
      const security = this.security(state, user.id);
      security.totpPendingSecretEncrypted = null;
      security.totpPendingExpiresAt = null;
      this.revokeUser(state, user.id);
      audit(
        state,
        user,
        "PASSWORD_RESET",
        `Contraseña recuperada con enlace de un solo uso; IP: ${ip}. Sesiones revocadas; segundo factor conservado.`,
      );
      return true;
    });
    if (!changed)
      throw new UnauthorizedException(
        "El enlace de recuperación no es válido o venció.",
      );
    return { message: "Contraseña actualizada. Inicia sesión nuevamente." };
  }

  async adminResetTotp(
    user: User,
    id: string,
    input: { currentPassword: string; code?: string; motivo: string },
  ) {
    requirePermission(user, "usuarios:editar");
    const observed = await this.passwordUser(user, input.currentPassword);
    await this.store.repository.mutate(async (state) => {
      this.currentUser(state, observed);
      const adminSecurity = this.security(state, user.id);
      if (
        adminSecurity.totpSecretEncrypted &&
        !(await this.validTotp(adminSecurity, input.code ?? ""))
      )
        throw new UnauthorizedException(
          "Confirma la operación con un código de autenticación válido y no utilizado.",
        );
      const target = state.users.find(
        (entry) => entry.id === id && entry.active,
      );
      if (!target) throw new NotFoundException("La cuenta no está disponible.");
      const targetSecurity = this.security(state, id);
      if (
        !targetSecurity.totpSecretEncrypted &&
        !targetSecurity.totpPendingSecretEncrypted
      )
        throw new ConflictException(
          "La cuenta no tiene segundo factor configurado.",
        );
      targetSecurity.totpSecretEncrypted = null;
      targetSecurity.totpPendingSecretEncrypted = null;
      targetSecurity.totpPendingExpiresAt = null;
      targetSecurity.lastTotpTimeStep = null;
      this.revokeUser(state, id);
      audit(
        state,
        user,
        "TOTP_ADMIN_RESET",
        `Cuenta: ${target.email}. Identidad verificada por administrador. Motivo: ${input.motivo}. Sesiones y desafíos revocados.`,
      );
    });
    return {
      message:
        "Segundo factor restablecido. La persona debe iniciar sesión de nuevo y configurar su autenticador.",
    };
  }

  private async failedLogin(email: string, ip: string, reason: string) {
    await this.store.repository.mutate((state) =>
      audit(
        state,
        { id: "", name: email, email, role: "ADMIN" },
        "LOGIN_FAILURE",
        `${reason}; IP: ${ip}`,
      ),
    );
  }
}
