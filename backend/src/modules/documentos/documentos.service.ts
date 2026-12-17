import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { z } from "zod";
import { StoreService } from "../../database/store.service";
import type { AppState, DocumentRecord, User } from "../../domain/types";
import { requirePermission } from "../../common/permissions/permissions.service";
import { cleanFileName } from "../../common/files/upload";
import { configuration } from "../../config/configuration";
import { audit } from "../auditoria/auditoria.service";

export const documentSchema = z
  .object({
    entityType: z.enum(["VEHICLE", "DRIVER", "TRIP", "COMPANY", "AVAILABILITY"]),
    entityId: z.string().uuid(),
    category: z.string().trim().min(2).max(80),
    expiresAt: z.string().datetime({ offset: true }).optional(),
  })
  .strict();
export const documentUpdateSchema = z
  .object({
    category: z.string().trim().min(2).max(80).optional(),
    expiresAt: z.string().datetime({ offset: true }).nullable().optional(),
    active: z.boolean().optional(),
    motivo: z.string().trim().min(5).max(1000),
  })
  .strict()
  .refine(
    (v) =>
      v.category !== undefined ||
      v.expiresAt !== undefined ||
      v.active !== undefined,
    "Incluye un cambio.",
  );
export const documentQuerySchema = z
  .object({
    entityType: z.enum(["VEHICLE", "DRIVER", "TRIP", "COMPANY", "AVAILABILITY"]).optional(),
    entityId: z.string().uuid().optional(),
    active: z.enum(["true", "false", "all"]).default("true"),
    expiringDays: z.coerce.number().int().min(0).max(365).optional(),
  })
  .strict();
const safeDocument = ({ storedName, sha256, ...document }: DocumentRecord) =>
  document;
function validateEntity(state: AppState, type: string, id: string) {
  const rows =
    type === "VEHICLE"
      ? state.vehicles
      : type === "DRIVER"
        ? state.drivers
        : type === "TRIP"
          ? state.trips
          : type === "COMPANY"
            ? state.companies
            : state.availabilityCheckIns ?? [];
  if (!rows.some((v) => v.id === id))
    throw new BadRequestException(
      "El recurso asociado al documento no existe.",
    );
}

@Injectable()
export class DocumentosService {
  private readonly folder = resolve(configuration().dataDirectory, "uploads");
  constructor(@Inject(StoreService) private readonly store: StoreService) {}
  async list(user: User, query: z.infer<typeof documentQuerySchema>) {
    requirePermission(user, "documentos:leer");
    const state = await this.store.repository.read();
    return state.documents
      .filter(
        (d) =>
          (!query.entityType || d.entityType === query.entityType) &&
          (!query.entityId || d.entityId === query.entityId) &&
          (query.active === "all" || d.active === (query.active === "true")) &&
          (query.expiringDays === undefined ||
            (d.expiresAt &&
              Date.parse(d.expiresAt) <=
                Date.now() + query.expiringDays * 86400000)),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(safeDocument);
  }
  async create(
    user: User,
    file: Express.Multer.File,
    input: z.infer<typeof documentSchema>,
  ) {
    requirePermission(user, "documentos:crear");
    if (!file?.buffer || file.size === 0 || file.size > 8 * 1024 * 1024)
      throw new BadRequestException("Adjunta un PDF, PNG o JPG de hasta 8 MB.");
    const bytes = file.buffer;
    const format =
      bytes.subarray(0, 5).toString("ascii") === "%PDF-"
        ? { mime: "application/pdf", extension: "pdf" }
        : bytes
              .subarray(0, 8)
              .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
          ? { mime: "image/png", extension: "png" }
          : bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
            ? { mime: "image/jpeg", extension: "jpg" }
            : null;
    if (!format)
      throw new BadRequestException(
        "El contenido no corresponde a un PDF, PNG o JPG permitido.",
      );
    const state = await this.store.repository.read();
    validateEntity(state, input.entityType, input.entityId);
    const id = randomUUID(),
      storedName = `${id}.${format.extension}`,
      sha256 = createHash("sha256").update(bytes).digest("hex");
    const originalName =
      cleanFileName(file.originalname).replace(/\.[^.]+$/, "") +
      "." +
      format.extension;
    const document: DocumentRecord = {
      ...input,
      id,
      originalName,
      storedName,
      mimeType: format.mime,
      size: bytes.length,
      sha256,
      createdAt: new Date().toISOString(),
      createdBy: user.id,
      active: true,
    };
    await mkdir(this.folder, { recursive: true });
    const path = join(this.folder, storedName);
    await writeFile(path, bytes, { flag: "wx", mode: 0o600 });
    try {
      return await this.store.repository.mutate((current) => {
        validateEntity(current, input.entityType, input.entityId);
        if (
          current.documents.some(
            (d) =>
              d.active &&
              d.entityId === input.entityId &&
              d.entityType === input.entityType &&
              d.sha256 === sha256,
          )
        )
          throw new ConflictException(
            "Este archivo ya está asociado a ese recurso.",
          );
        current.documents.push(document);
        audit(
          current,
          user,
          "DOCUMENTO_CREADO",
          `${document.category}: ${document.originalName}, recurso ${document.entityType}/${document.entityId}.`,
        );
        return safeDocument(document);
      });
    } catch (error) {
      await unlink(path).catch(() => {});
      throw error;
    }
  }
  async download(user: User, id: string) {
    requirePermission(user, "documentos:descargar");
    const state = await this.store.repository.read();
    const document = state.documents.find((d) => d.id === id && d.active);
    if (!document) throw new NotFoundException("Documento no disponible.");
    if (!/^[0-9a-f-]+\.(pdf|png|jpg)$/.test(document.storedName))
      throw new NotFoundException("Archivo no disponible.");
    let bytes: Buffer;
    try {
      bytes = await readFile(join(this.folder, document.storedName));
    } catch {
      throw new NotFoundException(
        "No se encontró el archivo. Revisa el respaldo de documentos.",
      );
    }
    if (
      bytes.length !== document.size ||
      createHash("sha256").update(bytes).digest("hex") !== document.sha256
    )
      throw new ConflictException(
        "El archivo almacenado cambió. Revisa el respaldo antes de descargar.",
      );
    return { bytes, mimeType: document.mimeType, name: document.originalName };
  }
  async update(
    user: User,
    id: string,
    input: z.infer<typeof documentUpdateSchema>,
  ) {
    requirePermission(user, "documentos:editar");
    return this.store.repository.mutate((state) => {
      const document = state.documents.find((d) => d.id === id);
      if (!document)
        throw new NotFoundException("No se encontró el documento.");
      const { motivo, ...changes } = input;
      Object.assign(document, changes);
      audit(
        state,
        user,
        "DOCUMENTO_ACTUALIZADO",
        `${document.originalName}: ${motivo}. ${JSON.stringify(changes)}`,
      );
      return safeDocument(document);
    });
  }
}
