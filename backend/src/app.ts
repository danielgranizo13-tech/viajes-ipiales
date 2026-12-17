import { BadRequestException, HttpException } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NextFunction, Request, Response } from "express";
import { json } from "express";
import "reflect-metadata";
import { AppModule } from "./app.module";
import { ErrorsFilter } from "./common/filters/errors.filter";
import { configuration } from "./config/configuration";
import { StoreService } from "./database/store.service";

export async function createApp(quiet = false) {
  const config = configuration();
  const app = await NestFactory.create(AppModule, {
    bodyParser: false,
    logger: quiet ? false : ["error", "warn", "log"],
  });
  app.setGlobalPrefix("api");
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Frame-Options", "DENY");
    next();
  });
  const parseJson = json({ limit: "100kb", strict: true });
  app.use((req: Request, res: Response, next: NextFunction) => {
    parseJson(req, res, (error?: { type?: string }) => {
      if (error?.type === "entity.parse.failed") {
        return next(
          new BadRequestException(
            "El cuerpo de la solicitud debe contener JSON válido.",
          ),
        );
      }
      if (error?.type === "entity.too.large") {
        return next(
          new HttpException(
            "La solicitud supera el tamaño máximo permitido de 100 KB.",
            413,
          ),
        );
      }
      next(error);
    });
  });
  app.enableCors({
    origin: config.frontendOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  });
  app.useGlobalFilters(new ErrorsFilter(app.get(StoreService)));
  app.enableShutdownHooks();
  await app.init();
  return app;
}
