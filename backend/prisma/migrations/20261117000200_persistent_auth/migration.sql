CREATE TABLE IF NOT EXISTS "AuthSession" (
  "id" TEXT PRIMARY KEY, "userId" TEXT NOT NULL, "tokenHash" VARCHAR(64) NOT NULL,
  "createdAt" TIMESTAMPTZ(3) NOT NULL, "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "revokedAt" TIMESTAMPTZ(3), "ip" VARCHAR(100) NOT NULL,
  CONSTRAINT "AuthSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "AuthSession_tokenHash_key" ON "AuthSession"("tokenHash");
CREATE INDEX IF NOT EXISTS "AuthSession_userId_idx" ON "AuthSession"("userId");
CREATE INDEX IF NOT EXISTS "AuthSession_expiresAt_idx" ON "AuthSession"("expiresAt");
CREATE TABLE IF NOT EXISTS "AuthChallenge" (
  "id" TEXT PRIMARY KEY, "userId" TEXT NOT NULL, "tokenHash" VARCHAR(64) NOT NULL,
  "purpose" VARCHAR(20) NOT NULL CHECK ("purpose" IN ('TOTP_LOGIN','PASSWORD_RESET')),
  "createdAt" TIMESTAMPTZ(3) NOT NULL, "expiresAt" TIMESTAMPTZ(3) NOT NULL, "usedAt" TIMESTAMPTZ(3),
  "attempts" INTEGER NOT NULL DEFAULT 0 CHECK ("attempts">=0),
  CONSTRAINT "AuthChallenge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "AuthChallenge_tokenHash_key" ON "AuthChallenge"("tokenHash");
CREATE INDEX IF NOT EXISTS "AuthChallenge_userId_idx" ON "AuthChallenge"("userId");
CREATE INDEX IF NOT EXISTS "AuthChallenge_expiresAt_idx" ON "AuthChallenge"("expiresAt");
CREATE TABLE IF NOT EXISTS "UserSecurity" (
  "userId" TEXT PRIMARY KEY, "totpSecretEncrypted" TEXT, "totpPendingSecretEncrypted" TEXT,
  "totpPendingExpiresAt" TIMESTAMPTZ(3), "lastTotpTimeStep" INTEGER,
  CONSTRAINT "UserSecurity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
