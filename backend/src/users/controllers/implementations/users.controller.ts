import type { Appearance, CardCompetenceSetting, SafeUser } from '@financeiro/shared';
import { Body, Controller, Get, Put } from '@nestjs/common';
import { CurrentUser } from '../../../auth/decorators/current-user/current-user.decorator.js';
import { RequestContext } from '../../../auth/models/request-context.js';
import { SaveAppearanceBodyDTO } from '../../dtos/appearance.dtos.js';
import { SaveCardCompetenceBodyDTO } from '../../dtos/card-competence.dtos.js';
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

  @Get('me/appearance')
  public getMyAppearance(@CurrentUser() context: RequestContext): Promise<Appearance> {
    return this.usersService.getAppearance(context.userId);
  }

  @Put('me/appearance')
  public saveMyAppearance(
    @CurrentUser() context: RequestContext,
    @Body() body: SaveAppearanceBodyDTO,
  ): Promise<Appearance> {
    return this.usersService.saveAppearance(context.userId, body);
  }

  @Get('me/card-competence')
  public getMyCardCompetence(
    @CurrentUser() context: RequestContext,
  ): Promise<CardCompetenceSetting> {
    return this.usersService.getCardCompetence(context.userId);
  }

  @Put('me/card-competence')
  public saveMyCardCompetence(
    @CurrentUser() context: RequestContext,
    @Body() body: SaveCardCompetenceBodyDTO,
  ): Promise<CardCompetenceSetting> {
    return this.usersService.saveCardCompetence(context.userId, body);
  }
}
