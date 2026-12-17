import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { configuration } from "../config/configuration";
import { createInitialState } from "../domain/seed";
import { StateRepository } from "../domain/types";
import { JsonRepository } from "./json.repository";
import { PrismaRepository } from "./prisma.repository";

@Injectable()
export class StoreService implements OnModuleInit, OnModuleDestroy {
  readonly repository: StateRepository;
  readonly storage: "postgresql" | "local-json";
  constructor() {
    const config = configuration();
    this.storage = config.databaseUrl ? "postgresql" : "local-json";
    this.repository = config.databaseUrl
      ? new PrismaRepository(config.databaseUrl)
      : new JsonRepository(config.dataDirectory);
  }
  async onModuleInit() {
    await this.repository.initialize(createInitialState);
  }
  async onModuleDestroy() {
    await this.repository.close();
  }
}
