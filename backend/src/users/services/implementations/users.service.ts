import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, type SafeUser } from '@financeiro/shared';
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
}
