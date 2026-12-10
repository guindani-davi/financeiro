import {
  type Appearance,
  type CardCompetenceSetting,
  findDaisyTheme,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  type SafeUser,
  ThemeMode,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { EntityNotFoundException } from '../../../common/exceptions/domain/implementations/entity-not-found/entity-not-found.exception.js';
import { ValidationFailedException } from '../../../common/exceptions/domain/implementations/validation-failed/validation-failed.exception.js';
import { IPasswordHasher } from '../../../crypto/i.password-hasher.js';
import { IIdGenerator } from '../../../ids/i.id-generator.js';
import type { User } from '../../models/user.model.js';
import { IUsersRepository } from '../../repositories/i.users.repository.js';
import { type CreateUserInput, IUsersService } from '../i.users.service.js';

@Injectable()
export class UsersService extends IUsersService {
  private readonly usersRepository: IUsersRepository;
  private readonly passwordHasher: IPasswordHasher;
  private readonly idGenerator: IIdGenerator;

  public constructor(
    usersRepository: IUsersRepository,
    passwordHasher: IPasswordHasher,
    idGenerator: IIdGenerator,
  ) {
    super();
    this.usersRepository = usersRepository;
    this.passwordHasher = passwordHasher;
    this.idGenerator = idGenerator;
  }

  public async getSafeById(id: User['id']): Promise<SafeUser> {
    const user = await this.findActiveById(id);
    if (!user) {
      throw new EntityNotFoundException('o usuário');
    }
    return user.toSafe();
  }

  public async listActiveSafe(): Promise<SafeUser[]> {
    const users = await this.usersRepository.listActive();
    return users.map((user) => user.toSafe());
  }

  public async findActiveById(id: User['id']): Promise<User | null> {
    const user = await this.usersRepository.getById(id);
    return user?.isActive() ? user : null;
  }

  public findActiveByEmail(email: User['email']): Promise<User | null> {
    return this.usersRepository.getActiveByEmail(email.trim().toLowerCase());
  }

  public async create(input: CreateUserInput, actorId: string | null): Promise<SafeUser> {
    if (
      input.password.length < PASSWORD_MIN_LENGTH ||
      input.password.length > PASSWORD_MAX_LENGTH
    ) {
      throw new ValidationFailedException([
        `password: a senha precisa ter entre ${PASSWORD_MIN_LENGTH} e ${PASSWORD_MAX_LENGTH} caracteres`,
      ]);
    }

    const user = await this.usersRepository.create(
      {
        id: this.idGenerator.generate(),
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        hashedPassword: await this.passwordHasher.hash(input.password),
      },
      actorId,
    );
    return user.toSafe();
  }

  public async getAppearance(id: User['id']): Promise<Appearance> {
    const user = await this.findActiveById(id);
    if (!user) throw new EntityNotFoundException('o usuário');
    return user.appearance;
  }

  public async saveAppearance(id: User['id'], appearance: Appearance): Promise<Appearance> {
    const errors: string[] = [];
    if (!Object.values(ThemeMode).includes(appearance.mode)) {
      errors.push('mode: escolha automático ou fixo');
    }
    const fields = [
      ['lightTheme', appearance.lightTheme],
      ['darkTheme', appearance.darkTheme],
      ['fixedTheme', appearance.fixedTheme],
    ] as const;
    for (const [field, name] of fields) {
      if (!findDaisyTheme(name)) errors.push(`${field}: o tema ${name} não existe`);
    }
    if (errors.length > 0) throw new ValidationFailedException(errors);

    if (!(await this.findActiveById(id))) throw new EntityNotFoundException('o usuário');
    const user = await this.usersRepository.updateAppearance(id, {
      mode: appearance.mode,
      lightTheme: appearance.lightTheme,
      darkTheme: appearance.darkTheme,
      fixedTheme: appearance.fixedTheme,
    });
    return user.appearance;
  }

  public async getCardCompetence(id: User['id']): Promise<CardCompetenceSetting> {
    const user = await this.findActiveById(id);
    if (!user) throw new EntityNotFoundException('o usuário');
    return { mode: user.cardCompetence };
  }

  public async saveCardCompetence(
    id: User['id'],
    setting: CardCompetenceSetting,
  ): Promise<CardCompetenceSetting> {
    if (!(await this.findActiveById(id))) throw new EntityNotFoundException('o usuário');
    const user = await this.usersRepository.updateCardCompetence(id, setting.mode);
    return { mode: user.cardCompetence };
  }
}
