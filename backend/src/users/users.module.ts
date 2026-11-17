import { Module } from '@nestjs/common';
import { UsersController } from './controllers/implementations/users.controller.js';
import { UserMapper } from './mappers/user.mapper.js';
import { IUsersRepository } from './repositories/i.users.repository.js';
import { UsersRepository } from './repositories/implementations/users.repository.js';
import { IUsersService } from './services/i.users.service.js';
import { UsersService } from './services/implementations/users.service.js';

@Module({
  controllers: [UsersController],
  providers: [
    UserMapper,
    { provide: IUsersRepository, useClass: UsersRepository },
    { provide: IUsersService, useClass: UsersService },
  ],
  exports: [IUsersService],
})
export class UsersModule {}
