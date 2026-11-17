import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import type { EnvironmentVariables } from '../common/config/environment-variables.js';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './controllers/implementations/auth.controller.js';
import { RefreshTokenCookie } from './cookies/refresh-token.cookie.js';
import { ClientHeaderGuard } from './guards/client-header/client-header.guard.js';
import { JwtGuard } from './guards/jwt/jwt.guard.js';
import { LoginAttemptLimiter } from './policies/login-attempt-limiter.js';
import { IAuthRepository } from './repositories/i.auth.repository.js';
import { ILoginAttemptsRepository } from './repositories/i.login-attempts.repository.js';
import { AuthRepository } from './repositories/implementations/auth.repository.js';
import { LoginAttemptsRepository } from './repositories/implementations/login-attempts.repository.js';
import { IAuthService } from './services/i.auth.service.js';
import { AuthService } from './services/implementations/auth.service.js';

@Module({
  imports: [
    UsersModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>) => ({
        secret: config.getOrThrow('JWT_SECRET', { infer: true }),
        signOptions: { algorithm: 'HS256' },
        verifyOptions: { algorithms: ['HS256'] },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    RefreshTokenCookie,
    ClientHeaderGuard,
    LoginAttemptLimiter,
    { provide: IAuthRepository, useClass: AuthRepository },
    { provide: ILoginAttemptsRepository, useClass: LoginAttemptsRepository },
    { provide: IAuthService, useClass: AuthService },
    { provide: APP_GUARD, useClass: JwtGuard },
  ],
})
export class AuthModule {}
