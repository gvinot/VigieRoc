import {
  IdSchema,
  UserAccountCreateSchema,
  UserRolesSchema,
  type ProvisionalPassword,
  type UserAccount,
  type UserAccountCreate,
  type UserRoles,
} from '@app/contracts';
import { Body, Controller, Get, HttpCode, Param, Post, Put } from '@nestjs/common';
import { Validated } from '../http/validation';
import { RequirePermission, User } from './access.decorators';
import type { CurrentUser } from './current-user.service';
import { UsersService } from './users.service';

/** Les comptes, pour l'administrateur (phase B, section 7). */
@RequirePermission('users.manage')
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  /** GET /v1/users */
  @Get()
  list(): Promise<UserAccount[]> {
    return this.users.list();
  }

  /** POST /v1/users */
  @Post()
  create(
    @Body(new Validated(UserAccountCreateSchema)) account: UserAccountCreate,
    @User() actor: CurrentUser,
  ): Promise<ProvisionalPassword> {
    return this.users.create(account, actor.id);
  }

  /** POST /v1/users/{id}/deactivation */
  @Post(':id/deactivation')
  @HttpCode(200)
  deactivate(
    @Param('id', new Validated(IdSchema)) id: string,
    @User() actor: CurrentUser,
  ): Promise<UserAccount> {
    return this.users.deactivate(id, actor.id);
  }

  /** POST /v1/users/{id}/reactivation */
  @Post(':id/reactivation')
  @HttpCode(200)
  reactivate(
    @Param('id', new Validated(IdSchema)) id: string,
    @User() actor: CurrentUser,
  ): Promise<ProvisionalPassword> {
    return this.users.reactivate(id, actor.id);
  }

  /** PUT /v1/users/{id}/roles */
  @Put(':id/roles')
  setRoles(
    @Param('id', new Validated(IdSchema)) id: string,
    @Body(new Validated(UserRolesSchema)) { roles }: UserRoles,
    @User() actor: CurrentUser,
  ): Promise<UserAccount> {
    return this.users.setRoles(id, roles, actor.id);
  }

  /** POST /v1/users/{id}/password-reset */
  @Post(':id/password-reset')
  @HttpCode(200)
  resetPassword(
    @Param('id', new Validated(IdSchema)) id: string,
    @User() actor: CurrentUser,
  ): Promise<ProvisionalPassword> {
    return this.users.resetPassword(id, actor.id);
  }
}
