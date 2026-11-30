import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module.js';
import { ReservesController } from './controllers/implementations/reserves.controller.js';
import { ReserveMapper } from './mappers/reserve.mapper.js';
import { IReservesRepository } from './repositories/i.reserves.repository.js';
import { ReservesRepository } from './repositories/implementations/reserves.repository.js';
import { IReservesService } from './services/i.reserves.service.js';
import { ReservesService } from './services/implementations/reserves.service.js';

@Module({
  imports: [AccountsModule],
  controllers: [ReservesController],
  providers: [
    ReserveMapper,
    { provide: IReservesRepository, useClass: ReservesRepository },
    { provide: IReservesService, useClass: ReservesService },
  ],
  exports: [IReservesService],
})
export class ReservesModule {}
