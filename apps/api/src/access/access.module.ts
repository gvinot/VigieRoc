import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AccessGuard } from './access.guard';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { CurrentUserService } from './current-user.service';
import { MeController } from './me.controller';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

/** Phase D, module `access` : connexion, comptes, rôles. Sa garde vaut pour toute l'application. */
@Module({
  controllers: [AuthController, MeController, UsersController],
  providers: [
    AuthService,
    CurrentUserService,
    UsersService,
    { provide: APP_GUARD, useClass: AccessGuard },
  ],
})
export class AccessModule {}
