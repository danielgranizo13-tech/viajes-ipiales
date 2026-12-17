import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { SecretVaultService } from "./secret-vault.service";
import { SecurityController, RecoveryController } from "./security.controller";

@Module({
  imports: [DatabaseModule],
  controllers: [AuthController, SecurityController, RecoveryController],
  providers: [AuthService, SecretVaultService],
  exports: [AuthService],
})
export class AuthModule {}
