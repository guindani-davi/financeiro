import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module.js';
import { TransfersController } from './controllers/implementations/transfers.controller.js';
import { TransferMapper } from './mappers/transfer.mapper.js';
import { ITransfersRepository } from './repositories/i.transfers.repository.js';
import { TransfersRepository } from './repositories/implementations/transfers.repository.js';
import { ITransfersService } from './services/i.transfers.service.js';
import { TransfersService } from './services/implementations/transfers.service.js';

@Module({
  imports: [AccountsModule],
  controllers: [TransfersController],
  providers: [
    TransferMapper,
    { provide: ITransfersRepository, useClass: TransfersRepository },
    { provide: ITransfersService, useClass: TransfersService },
  ],
})
export class TransfersModule {}
