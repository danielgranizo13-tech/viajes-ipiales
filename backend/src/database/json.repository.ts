import { randomUUID } from "node:crypto";
import {
  mkdir,
  open,
  readFile,
  rename,
  unlink,
  writeFile,
} from "node:fs/promises";
import { join, resolve } from "node:path";
import { AppState, StateRepository } from "../domain/types";
import { normalizeState } from "../domain/state-migration";
import { assertHistoryPreserved } from "./state-integrity";

export class JsonRepository implements StateRepository {
  private state!: AppState;
  private queue: Promise<unknown> = Promise.resolve();
  private readonly folder: string;
  private readonly path: string;
  private lockHeld = false;
  constructor(folder: string) {
    this.folder = resolve(folder);
    this.path = join(this.folder, "store.json");
  }
  async initialize(seed: () => Promise<AppState>): Promise<void> {
    await mkdir(this.folder, { recursive: true });
    try {
      const handle = await open(join(this.folder, "store.lock"), "wx");
      await handle.writeFile(String(process.pid));
      await handle.close();
      this.lockHeld = true;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "EEXIST")
        throw new Error(
          `El almacén ${this.folder} está en uso o conserva store.lock de una interrupción. No inicies dos API sobre la misma carpeta. Revisa el PID del archivo antes de retirar un bloqueo obsoleto.`,
        );
      throw e;
    }
    try {
      let text: string;
      try {
        text = await readFile(this.path, "utf8");
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
        this.state = normalizeState(await seed());
        await this.persist(this.state);
        return;
      }
      const parsed = JSON.parse(text) as { schemaVersion?: number };
      this.state = normalizeState(parsed);
      if (JSON.stringify(parsed) !== JSON.stringify(this.state)) {
        if (parsed.schemaVersion === 1) {
          await writeFile(
            join(this.folder, `store.v1.${Date.now()}.backup.json`),
            text,
            { flag: "wx", mode: 0o600 },
          );
        }
        await this.persist(this.state);
      }
    } catch (e) {
      await this.close();
      throw e;
    }
  }
  async read(): Promise<AppState> {
    await this.queue;
    return structuredClone(this.state);
  }
  async mutate<T>(operation: (state: AppState) => T | Promise<T>): Promise<T> {
    const task = this.queue.then(async () => {
      const draft = structuredClone(this.state);
      const result = await operation(draft);
      const normalized = normalizeState(draft);
      assertHistoryPreserved(this.state, normalized);
      await this.persist(normalized);
      this.state = normalized;
      return structuredClone(result);
    });
    this.queue = task.catch(() => undefined);
    return task;
  }
  private async persist(state: AppState): Promise<void> {
    const temp = join(this.folder, `store.${randomUUID()}.tmp`);
    try {
      await writeFile(temp, JSON.stringify(state, null, 2), {
        encoding: "utf8",
        mode: 0o600,
      });
      await rename(temp, this.path);
    } catch (e) {
      await unlink(temp).catch(() => undefined);
      throw e;
    }
  }
  async close(): Promise<void> {
    await this.queue;
    if (this.lockHeld) {
      await unlink(join(this.folder, "store.lock")).catch(() => undefined);
      this.lockHeld = false;
    }
  }
}
