import type { Account } from '@financeiro/shared';
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { CurrentUser } from '../../../auth/decorators/current-user/current-user.decorator.js';
import { RequestContext } from '../../../auth/models/request-context.js';
import { CreateAccountBodyDTO, UpdateAccountBodyDTO } from '../../dtos/account.dtos.js';
import { IAccountsService } from '../../services/i.accounts.service.js';
import { IAccountsController } from '../i.accounts.controller.js';

@Controller('accounts')
export class AccountsController extends IAccountsController {
  private readonly accountsService: IAccountsService;

  public constructor(accountsService: IAccountsService) {
    super();
    this.accountsService = accountsService;
  }

  @Get()
  public list(): Promise<Account[]> {
    return this.accountsService.list();
  }

  @Get(':id')
  public getById(@Param('id', ParseUUIDPipe) id: string): Promise<Account> {
    return this.accountsService.getById(id);
  }

  @Post()
  public create(
    @Body() body: CreateAccountBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<Account> {
    return this.accountsService.create(body, context);
  }

  @Patch(':id')
  public update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateAccountBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<Account> {
    return this.accountsService.update(id, body, context);
  }
}
