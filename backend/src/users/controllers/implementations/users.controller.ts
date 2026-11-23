import type { SafeUser } from '@financeiro/shared';
import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from '../../../auth/decorators/current-user/current-user.decorator.js';
import { RequestContext } from '../../../auth/models/request-context.js';
import { IUsersService } from '../../services/i.users.service.js';
import { IUsersController } from '../i.users.controller.js';

@Controller('users')
export class UsersController extends IUsersController {
  private readonly usersService: IUsersService;

  public constructor(usersService: IUsersService) {
    super();
    this.usersService = usersService;
  }

  @Get()
  public list(): Promise<SafeUser[]> {
    return this.usersService.listActiveSafe();
  }

  @Get('me')
  public getMe(@CurrentUser() context: RequestContext): Promise<SafeUser> {
    return this.usersService.getSafeById(context.userId);
  }
}
