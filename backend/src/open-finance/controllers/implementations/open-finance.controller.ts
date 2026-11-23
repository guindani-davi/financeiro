import type {
  OpenFinanceConnection,
  PluggyCredentialsStatus,
  ProviderAccount,
} from '@financeiro/shared';
import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { CurrentUser } from '../../../auth/decorators/current-user/current-user.decorator.js';
import { RequestContext } from '../../../auth/models/request-context.js';
import {
  CreateConnectionBodyDTO,
  SaveConnectionLinksBodyDTO,
  SavePluggyCredentialsBodyDTO,
  UpdateConnectionBodyDTO,
} from '../../dtos/open-finance.dtos.js';
import { IOpenFinanceService } from '../../services/i.open-finance.service.js';
import { IOpenFinanceController } from '../i.open-finance.controller.js';

@Controller('open-finance')
export class OpenFinanceController extends IOpenFinanceController {
  private readonly openFinanceService: IOpenFinanceService;

  public constructor(openFinanceService: IOpenFinanceService) {
    super();
    this.openFinanceService = openFinanceService;
  }

  @Get('credentials')
  public getCredentials(@CurrentUser() context: RequestContext): Promise<PluggyCredentialsStatus> {
    return this.openFinanceService.getCredentials(context);
  }

  @Put('credentials')
  public saveCredentials(
    @Body() body: SavePluggyCredentialsBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<PluggyCredentialsStatus> {
    return this.openFinanceService.saveCredentials(body, context);
  }

  @Get('connections')
  public listConnections(@CurrentUser() context: RequestContext): Promise<OpenFinanceConnection[]> {
    return this.openFinanceService.listConnections(context);
  }

  @Post('connections')
  public createConnection(
    @Body() body: CreateConnectionBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<OpenFinanceConnection> {
    return this.openFinanceService.createConnection(body, context);
  }

  @Patch('connections/:id')
  public updateConnection(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateConnectionBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<OpenFinanceConnection> {
    return this.openFinanceService.updateConnection(id, body, context);
  }

  @Get('connections/:id/provider-accounts')
  public listProviderAccounts(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() context: RequestContext,
  ): Promise<ProviderAccount[]> {
    return this.openFinanceService.listProviderAccounts(id, context);
  }

  @Put('connections/:id/links')
  public saveLinks(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SaveConnectionLinksBodyDTO,
    @CurrentUser() context: RequestContext,
  ): Promise<ProviderAccount[]> {
    return this.openFinanceService.saveLinks(id, body, context);
  }
}
