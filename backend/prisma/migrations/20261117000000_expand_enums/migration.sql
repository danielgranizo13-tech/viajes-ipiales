-- Enum additions are committed before the following migration uses them in indexes.
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'GERENCIA';
ALTER TYPE "Stage" ADD VALUE IF NOT EXISTS 'CANCELADO';
ALTER TYPE "Stage" ADD VALUE IF NOT EXISTS 'HISTORICO';
