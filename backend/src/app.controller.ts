import { Controller, Get, GoneException, Inject } from "@nestjs/common";
import { AppService } from "./app.service";
import { CurrentUser } from "./common/decorators/current-user.decorator";
import { Public } from "./common/decorators/public.decorator";
import { StoreService } from "./database/store.service";
import { User } from "./domain/types";
@Controller()
export class AppController {
  constructor(
    @Inject(AppService) private readonly service: AppService,
    @Inject(StoreService) private readonly store: StoreService,
  ) {}
  @Get("bootstrap") bootstrap() {
    throw new GoneException(
      "Este recurso fue retirado. Utiliza los recursos autorizados para tu cuenta.",
    );
  }
  @Get("dashboard") dashboard(@CurrentUser() user: User) {
    return this.service.dashboard(user);
  }
  @Public() @Get("health") health() {
    return { status: "ok", storage: this.store.storage };
  }
}
