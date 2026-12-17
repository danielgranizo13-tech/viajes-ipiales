import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { configuration } from "../../config/configuration";

/** Only encrypted TOTP secrets enter persistence; the encryption key remains external. */
@Injectable()
export class SecretVaultService {
  private keyPromise?: Promise<Buffer>;
  private async loadKey(): Promise<Buffer> {
    const config = configuration();
    if (config.authEncryptionKey)
      return Buffer.from(config.authEncryptionKey, "base64");
    await mkdir(config.dataDirectory, { recursive: true });
    const file = join(config.dataDirectory, "auth-encryption.key");
    try {
      await writeFile(file, randomBytes(32).toString("base64"), {
        flag: "wx",
        mode: 0o600,
      });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
    const key = Buffer.from((await readFile(file, "utf8")).trim(), "base64");
    if (key.length !== 32)
      throw new ServiceUnavailableException(
        "La clave de seguridad local no es válida.",
      );
    return key;
  }
  private key() {
    return (this.keyPromise ??= this.loadKey());
  }
  async encrypt(secret: string): Promise<string> {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", await this.key(), iv);
    const data = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
    return [
      "v1",
      iv.toString("base64url"),
      cipher.getAuthTag().toString("base64url"),
      data.toString("base64url"),
    ].join(".");
  }
  async decrypt(encrypted: string): Promise<string> {
    try {
      const [version, iv, tag, data] = encrypted.split(".");
      if (version !== "v1" || !iv || !tag || !data)
        throw new Error("Invalid envelope");
      const cipher = createDecipheriv(
        "aes-256-gcm",
        await this.key(),
        Buffer.from(iv, "base64url"),
      );
      cipher.setAuthTag(Buffer.from(tag, "base64url"));
      return Buffer.concat([
        cipher.update(Buffer.from(data, "base64url")),
        cipher.final(),
      ]).toString("utf8");
    } catch {
      throw new ServiceUnavailableException(
        "No se pudo abrir la configuración de seguridad. Revisa la clave local del servidor.",
      );
    }
  }
}
