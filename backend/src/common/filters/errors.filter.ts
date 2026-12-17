import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  Logger,
} from "@nestjs/common";
import { Response } from "express";
import { StoreService } from "../../database/store.service";
import type { AuthRequest } from "../guards/auth.guard";
import { audit } from "../../modules/auditoria/auditoria.service";

@Catch()
export class ErrorsFilter implements ExceptionFilter {
  constructor(private readonly store?: StoreService) {}
  async catch(error: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (error instanceof HttpException) {
      const status = error.getStatus();
      if (status === 403 && this.store) {
        const request = host.switchToHttp().getRequest<AuthRequest>();
        if (request.user) {
          try {
            await this.store.repository.mutate((state) =>
              audit(
                state,
                request.user,
                "ACCESS_DENIED",
                `${request.method} ${request.path}; IP: ${request.ip || "local"}`,
              ),
            );
          } catch {
            Logger.error(
              "No se pudo registrar la denegación de acceso.",
              "Auditoria",
            );
          }
        }
      }
      const body = error.getResponse();
      res
        .status(status)
        .json(
          typeof body === "string"
            ? { statusCode: status, message: body }
            : { statusCode: status, ...body },
        );
      return;
    }
    const known = error as { code?: string; type?: string };
    if (known.type === "entity.parse.failed") {
      res.status(400).json({
        statusCode: 400,
        message: "El cuerpo de la solicitud debe contener JSON válido.",
      });
      return;
    }
    if (known.type === "entity.too.large") {
      res.status(413).json({
        statusCode: 413,
        message: "La solicitud supera el tamaño máximo permitido de 100 KB.",
      });
      return;
    }
    if (known.code === "P2002") {
      res.status(409).json({
        statusCode: 409,
        message:
          "Ya existe un registro o una asignación activa con estos datos.",
      });
      return;
    }
    if (known.code === "P2003") {
      res.status(400).json({
        statusCode: 400,
        message: "La relación con otro registro no es válida.",
      });
      return;
    }
    Logger.error(
      error instanceof Error ? error.message : "Error interno",
      "API",
    );
    res.status(500).json({
      statusCode: 500,
      message: "No se pudo completar la operación. Inténtalo nuevamente.",
    });
  }
}
