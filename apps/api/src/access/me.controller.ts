import { PasswordChangeSchema, type Me, type PasswordChange } from '@app/contracts';
import { borrowers, type Database } from '@app/db';
import { basketActions, hasMemberInterface, hasReserveEntry, seesDisposalQueue } from '@app/domain';
import { Body, Controller, Get, HttpCode, Inject, Post, Req, Res } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { Request, Response } from 'express';
import { DATABASE } from '../database/database.module';
import { Validated } from '../http/validation';
import { SignedIn, SignedInWithAnyPassword, User } from './access.decorators';
import { AuthService } from './auth.service';
import type { CurrentUser } from './current-user.service';

@Controller('me')
export class MeController {
  constructor(
    private readonly auth: AuthService,
    @Inject(DATABASE) private readonly db: Database,
  ) {}

  /** GET /v1/me : la même réponse que l'API simulée (`MeSchema`). */
  @Get()
  @SignedIn()
  async read(@User() user: CurrentUser): Promise<Me> {
    const [borrower] = await this.db
      .select({ id: borrowers.id, adultConfirmedAt: borrowers.adultConfirmedAt })
      .from(borrowers)
      .where(eq(borrowers.userId, user.id));
    const permissions = [...user.permissions];
    const adultConfirmed = borrower !== undefined && borrower.adultConfirmedAt !== null;
    return {
      id: user.id,
      displayName: user.displayName,
      roles: [...user.roles],
      permissions,
      ppeQualified: user.ppeQualified,
      disposalQueue: seesDisposalQueue(user.permissions),
      memberInterface: hasMemberInterface(user.roles),
      reserveEntry: hasReserveEntry(user.roles, adultConfirmed),
      // H170 : la permission et l'habilitation. Sans habilitation, la permission est déjà retirée.
      inspectionQueue: user.permissions.has('inspection.record'),
      basketActions: basketActions(permissions, user.ppeQualified),
      ...(borrower === undefined ? {} : { borrowerId: borrower.id }),
    };
  }

  /** POST /v1/me/password */
  @Post('password')
  @HttpCode(204)
  @SignedInWithAnyPassword()
  changePassword(
    @User() user: CurrentUser,
    @Body(new Validated(PasswordChangeSchema)) change: PasswordChange,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    return this.auth.changePassword(user.id, change, request, response);
  }
}
