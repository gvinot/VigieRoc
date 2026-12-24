import { SignInSchema, type SignIn, type SignedIn } from '@app/contracts';
import { Body, Controller, HttpCode, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Validated } from '../http/validation';
import { Public } from './access.decorators';
import { AuthService } from './auth.service';

@Public()
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** POST /v1/auth/sign-in */
  @Post('sign-in')
  @HttpCode(200)
  signIn(
    @Body(new Validated(SignInSchema)) credentials: SignIn,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<SignedIn> {
    return this.auth.signIn(credentials, request, response);
  }

  /** POST /v1/auth/sign-out : sans session ouverte, ne change rien. */
  @Post('sign-out')
  @HttpCode(204)
  signOut(@Req() request: Request, @Res({ passthrough: true }) response: Response): Promise<void> {
    return this.auth.signOut(request, response);
  }
}
