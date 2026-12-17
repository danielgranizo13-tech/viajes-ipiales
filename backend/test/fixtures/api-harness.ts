import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";
import type { AddressInfo } from "node:net";
import { createApp } from "../../src/app";
import { StoreService } from "../../src/database/store.service";

export async function apiHarness() {
  const directory = await mkdtemp(join(tmpdir(), "transporte-security-test-"));
  const previous = {
    DATABASE_URL: process.env.DATABASE_URL,
    APP_DATA_DIR: process.env.APP_DATA_DIR,
    SEED_DEMO: process.env.SEED_DEMO,
  };
  delete process.env.DATABASE_URL;
  process.env.APP_DATA_DIR = directory;
  process.env.SEED_DEMO = "true";
  let app = await createApp(true);
  let base = "";
  const listen = async () => {
    await app.listen(0, "127.0.0.1");
    base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}/api`;
  };
  await listen();
  return {
    directory,
    store: () => app.get(StoreService),
    async restart() {
      await app.close();
      app = await createApp(true);
      await listen();
    },
    async api(path: string, method = "GET", body?: unknown, token?: string) {
      const multipart = body instanceof FormData;
      const response = await fetch(base + path, {
        method,
        headers: {
          ...(body === undefined || multipart
            ? {}
            : { "Content-Type": "application/json" }),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        ...(body === undefined
          ? {}
          : { body: multipart ? body : JSON.stringify(body) }),
      });
      const text = await response.text();
      return {
        status: response.status,
        data:
          response.headers.get("content-type")?.includes("json") && text
            ? JSON.parse(text)
            : text,
      };
    },
    async close() {
      await app.close();
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      if (!resolve(directory).startsWith(resolve(tmpdir()) + sep))
        throw new Error("Unsafe temporary cleanup path");
      await rm(directory, { recursive: true, force: true });
    },
  };
}
