import type { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { EnvironmentVariables } from '../../../common/config/environment-variables.js';
import { Sha256TokenHasher } from '../../../crypto/implementations/sha256.token-hasher.js';
import {
  FakeAuthRepository,
  FakeClock,
  FakeEmailService,
  FakeLoginAttemptsRepository,
  FakePasswordHasher,
  FakeUsersService,
  SequentialIdGenerator,
} from '../../../testing/fakes.js';
import { User } from '../../../users/models/user.model.js';
import { InvalidCredentialsException } from '../../exceptions/invalid-credentials/invalid-credentials.exception.js';
import { InvalidPasswordResetTokenException } from '../../exceptions/invalid-password-reset-token/invalid-password-reset-token.exception.js';
import { InvalidRefreshTokenException } from '../../exceptions/invalid-refresh-token/invalid-refresh-token.exception.js';
import { TooManyLoginAttemptsException } from '../../exceptions/too-many-login-attempts/too-many-login-attempts.exception.js';
import { LoginAttemptLimiter } from '../../policies/login-attempt-limiter.js';
import { AuthService } from './auth.service.js';

const PASSWORD = 'senha-correta-e-longa';
const IP = '203.0.113.10';

function setup() {
  const clock = new FakeClock();
  const authRepository = new FakeAuthRepository(clock);
  const attempts = new FakeLoginAttemptsRepository(clock);
  const usersService = new FakeUsersService();
  const passwordHasher = new FakePasswordHasher();
  const tokenHasher = new Sha256TokenHasher();
  const emailService = new FakeEmailService();
  const jwtService = new JwtService({ secret: 'segredo-de-teste-com-mais-de-32-caracteres' });
  const values: Partial<Record<keyof EnvironmentVariables, unknown>> = {
    ACCESS_TOKEN_TTL_SECONDS: 900,
    REFRESH_TOKEN_TTL_DAYS: 30,
    PASSWORD_RESET_TTL_MINUTES: 60,
    APP_URL: 'https://financeiro.example/',
  };
  const config = {
    getOrThrow: (key: keyof EnvironmentVariables) => values[key],
  } as unknown as ConfigService<EnvironmentVariables, true>;

  usersService.users.push(
    new User('user-davi', 'Davi', 'davi@example.com', `hashed:${PASSWORD}`, null),
    new User('user-arquivado', 'Antigo', 'antigo@example.com', `hashed:${PASSWORD}`, new Date()),
  );

  const service = new AuthService(
    authRepository,
    usersService,
    passwordHasher,
    tokenHasher,
    new LoginAttemptLimiter(attempts, clock),
    emailService,
    jwtService,
    new SequentialIdGenerator(),
    clock,
    config,
  );

  return { service, clock, authRepository, attempts, passwordHasher, emailService, jwtService };
}

describe('AuthService', () => {
  describe('login', () => {
    it('emite access token, refresh token e registra o sucesso', async () => {
      const { service, authRepository, attempts, jwtService } = setup();

      const session = await service.login({ email: 'DAVI@example.com', password: PASSWORD }, IP);

      expect(session.user).toEqual({ id: 'user-davi', name: 'Davi', email: 'davi@example.com' });
      await expect(jwtService.verifyAsync(session.accessToken)).resolves.toMatchObject({
        sub: 'user-davi',
      });
      expect(session.accessTokenExpiresAt.toISOString()).toBe('2026-11-16T12:15:00.000Z');
      expect(session.refreshTokenExpiresAt.toISOString()).toBe('2026-12-16T12:00:00.000Z');
      expect(authRepository.refreshTokens[0]?.hashedToken).not.toBe(session.refreshToken);
      expect(attempts.attempts).toMatchObject([{ succeeded: true, userId: 'user-davi' }]);
    });

    it('recusa senha errada e registra a falha', async () => {
      const { service, attempts } = setup();
      await expect(
        service.login({ email: 'davi@example.com', password: 'errada-errada' }, IP),
      ).rejects.toBeInstanceOf(InvalidCredentialsException);
      expect(attempts.attempts).toMatchObject([{ succeeded: false, userId: 'user-davi' }]);
    });

    it('e-mail inexistente ou arquivado responde igual e gasta o tempo do bcrypt', async () => {
      const { service, passwordHasher } = setup();
      for (const email of ['ninguem@example.com', 'antigo@example.com']) {
        await expect(service.login({ email, password: PASSWORD }, IP)).rejects.toBeInstanceOf(
          InvalidCredentialsException,
        );
      }
      expect(passwordHasher.simulatedCompares).toBe(2);
    });

    it('bloqueia após 5 falhas do mesmo e-mail, mesmo com a senha certa', async () => {
      const { service, clock } = setup();
      for (let attempt = 0; attempt < LoginAttemptLimiter.MAX_FAILURES_PER_EMAIL; attempt++) {
        clock.advanceMinutes(1);
        await expect(
          service.login({ email: 'davi@example.com', password: 'errada-errada' }, IP),
        ).rejects.toBeInstanceOf(InvalidCredentialsException);
      }
      await expect(
        service.login({ email: 'davi@example.com', password: PASSWORD }, IP),
      ).rejects.toBeInstanceOf(TooManyLoginAttemptsException);

      clock.advanceMinutes(LoginAttemptLimiter.WINDOW_MINUTES);
      await expect(
        service.login({ email: 'davi@example.com', password: PASSWORD }, IP),
      ).resolves.toBeDefined();
    });

    it('login cuja senha foi trocada durante a comparação não cria sessão', async () => {
      const { service, passwordHasher, authRepository, attempts } = setup();
      vi.spyOn(passwordHasher, 'compare').mockImplementation(() => {
        // A redefinição termina enquanto o bcrypt confere a senha antiga.
        authRepository.passwords.set('user-davi', 'hashed:senha-nova-bem-longa');
        return Promise.resolve(true);
      });

      await expect(
        service.login({ email: 'davi@example.com', password: PASSWORD }, IP),
      ).rejects.toBeInstanceOf(InvalidCredentialsException);
      expect(authRepository.activeRefreshTokens('user-davi')).toBe(0);
      expect(attempts.attempts).toMatchObject([{ succeeded: false, userId: 'user-davi' }]);
    });

    it('tentativas simultâneas também respeitam o limite (reserva antes de conferir a senha)', async () => {
      const { service, passwordHasher, attempts } = setup();
      const compare = vi.spyOn(passwordHasher, 'compare');

      const results = await Promise.allSettled(
        Array.from({ length: 100 }, (_, index) =>
          service.login({ email: 'davi@example.com', password: `errada-${index}-xxxx` }, IP),
        ),
      );

      const blocked = results.filter(
        (result) =>
          result.status === 'rejected' && result.reason instanceof TooManyLoginAttemptsException,
      );
      expect(compare).toHaveBeenCalledTimes(LoginAttemptLimiter.MAX_FAILURES_PER_EMAIL);
      expect(blocked).toHaveLength(100 - LoginAttemptLimiter.MAX_FAILURES_PER_EMAIL);
      expect(attempts.attempts).toHaveLength(LoginAttemptLimiter.MAX_FAILURES_PER_EMAIL);
      expect(attempts.attempts.every((attempt) => attempt.succeeded === false)).toBe(true);
    });
  });

  describe('refresh', () => {
    it('troca o refresh token (rotação) e revoga o anterior', async () => {
      const { service, authRepository } = setup();
      const first = await service.login({ email: 'davi@example.com', password: PASSWORD }, IP);

      const second = await service.refresh(first.refreshToken);

      expect(second.refreshToken).not.toBe(first.refreshToken);
      expect(authRepository.activeRefreshTokens('user-davi')).toBe(1);
    });

    it('reuso de um token já usado encerra todas as sessões', async () => {
      const { service, authRepository, clock } = setup();
      const first = await service.login({ email: 'davi@example.com', password: PASSWORD }, IP);
      await service.refresh(first.refreshToken);

      clock.advanceMinutes(2);
      await expect(service.refresh(first.refreshToken)).rejects.toBeInstanceOf(
        InvalidRefreshTokenException,
      );
      expect(authRepository.activeRefreshTokens('user-davi')).toBe(0);
    });

    it('resposta de renovação perdida: o token antigo vale logo depois, se o novo não foi usado', async () => {
      const { service, authRepository } = setup();
      const first = await service.login({ email: 'davi@example.com', password: PASSWORD }, IP);
      const lost = await service.refresh(first.refreshToken); // o navegador não recebeu

      const retried = await service.refresh(first.refreshToken);

      expect(retried.refreshToken).not.toBe(lost.refreshToken);
      expect(authRepository.activeRefreshTokens('user-davi')).toBe(1);
      await expect(service.refresh(retried.refreshToken)).resolves.toBeDefined();
    });

    it('token antigo apresentado depois que o novo já foi usado é reuso, mesmo na janela', async () => {
      const { service, authRepository } = setup();
      const first = await service.login({ email: 'davi@example.com', password: PASSWORD }, IP);
      const second = await service.refresh(first.refreshToken);
      await service.refresh(second.refreshToken);

      await expect(service.refresh(first.refreshToken)).rejects.toBeInstanceOf(
        InvalidRefreshTokenException,
      );
      expect(authRepository.activeRefreshTokens('user-davi')).toBe(0);
    });

    it('recusa token ausente, desconhecido ou expirado', async () => {
      const { service, clock } = setup();
      await expect(service.refresh(null)).rejects.toBeInstanceOf(InvalidRefreshTokenException);
      await expect(service.refresh('inventado')).rejects.toBeInstanceOf(
        InvalidRefreshTokenException,
      );

      const session = await service.login({ email: 'davi@example.com', password: PASSWORD }, IP);
      clock.advanceMinutes(31 * 24 * 60);
      await expect(service.refresh(session.refreshToken)).rejects.toBeInstanceOf(
        InvalidRefreshTokenException,
      );
    });
  });

  it('logout revoga só a sessão atual', async () => {
    const { service, authRepository } = setup();
    const phone = await service.login({ email: 'davi@example.com', password: PASSWORD }, IP);
    await service.login({ email: 'davi@example.com', password: PASSWORD }, IP);

    await service.logout(phone.refreshToken);

    expect(authRepository.activeRefreshTokens('user-davi')).toBe(1);
    await expect(service.logout(null)).resolves.toBeUndefined();
  });

  describe('redefinição de senha', () => {
    it('não envia nada para e-mail desconhecido', async () => {
      const { service, emailService } = setup();
      await service.startPasswordReset({ email: 'ninguem@example.com' });
      expect(emailService.sent).toHaveLength(0);
    });

    it('envia link com o token no fragmento e conclui uma única vez', async () => {
      const { service, emailService, authRepository } = setup();
      await service.login({ email: 'davi@example.com', password: PASSWORD }, IP);

      await service.startPasswordReset({ email: 'davi@example.com' });
      const url = emailService.sent[0]?.resetUrl ?? '';
      expect(url).toMatch(/^https:\/\/financeiro\.example\/reset-password#token=[\w-]{43}$/);
      const token = decodeURIComponent(url.split('#token=')[1] ?? '');

      await service.completePasswordReset({ token, newPassword: 'nova-senha-bem-longa' });
      expect(authRepository.passwords.get('user-davi')).toBe('hashed:nova-senha-bem-longa');
      expect(authRepository.activeRefreshTokens('user-davi')).toBe(0);

      await expect(
        service.completePasswordReset({ token, newPassword: 'outra-senha-bem-longa' }),
      ).rejects.toBeInstanceOf(InvalidPasswordResetTokenException);
    });

    it('um novo pedido invalida o link anterior', async () => {
      const { service, emailService } = setup();
      await service.startPasswordReset({ email: 'davi@example.com' });
      await service.startPasswordReset({ email: 'davi@example.com' });
      const oldToken = decodeURIComponent(emailService.sent[0]?.resetUrl.split('#token=')[1] ?? '');

      await expect(
        service.completePasswordReset({ token: oldToken, newPassword: 'nova-senha-bem-longa' }),
      ).rejects.toBeInstanceOf(InvalidPasswordResetTokenException);
    });

    it('limita os pedidos por usuário: 3 por hora e 5 por dia, sem mudar a resposta', async () => {
      const { service, emailService, clock } = setup();
      for (let request = 0; request < 4; request++) {
        await expect(
          service.startPasswordReset({ email: 'davi@example.com' }),
        ).resolves.toBeUndefined();
      }
      expect(emailService.sent).toHaveLength(AuthService.RESET_MAX_PER_HOUR);

      // O link em uso continua valendo: o pedido recusado não invalida nada.
      const lastToken = decodeURIComponent(
        emailService.sent.at(-1)?.resetUrl.split('#token=')[1] ?? '',
      );
      await expect(
        service.completePasswordReset({ token: lastToken, newPassword: 'nova-senha-bem-longa' }),
      ).resolves.toBeUndefined();

      clock.advanceMinutes(61);
      for (let request = 0; request < 3; request++) {
        await service.startPasswordReset({ email: 'davi@example.com' });
      }
      expect(emailService.sent).toHaveLength(AuthService.RESET_MAX_PER_DAY);
    });

    it('link expira em 1 hora', async () => {
      const { service, emailService, clock } = setup();
      await service.startPasswordReset({ email: 'davi@example.com' });
      const token = decodeURIComponent(emailService.sent[0]?.resetUrl.split('#token=')[1] ?? '');

      clock.advanceMinutes(61);
      await expect(
        service.completePasswordReset({ token, newPassword: 'nova-senha-bem-longa' }),
      ).rejects.toBeInstanceOf(InvalidPasswordResetTokenException);
    });
  });
});
