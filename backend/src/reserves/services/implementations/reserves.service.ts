import {
  AccountType,
  type AddReserveLinkBody,
  type CreateReserveBody,
  type EndReserveLinkBody,
  type Reserve,
  type ReserveLink,
  type ReserveProgress,
  ReserveShareKind,
  type ReserveSummary,
  ReferenceMonth,
  RESERVE_PERCENT_SCALE,
  type UpdateReserveBody,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { AccountArchivedException } from '../../../accounts/exceptions/account-archived/account-archived.exception.js';
import { IAccountsService } from '../../../accounts/services/i.accounts.service.js';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { IClock } from '../../../clock/i.clock.js';
import { ConcurrentModificationException } from '../../../common/exceptions/domain/implementations/concurrent-modification/concurrent-modification.exception.js';
import { EntityNotFoundException } from '../../../common/exceptions/domain/implementations/entity-not-found/entity-not-found.exception.js';
import { ValidationFailedException } from '../../../common/exceptions/domain/implementations/validation-failed/validation-failed.exception.js';
import { todayInSaoPaulo } from '../../../commitments/policies/months.js';
import { IIdGenerator } from '../../../ids/i.id-generator.js';
import type { ReserveData } from '../../mappers/reserve.mapper.js';
import { monthsToTarget, percentOfTarget } from '../../policies/reserve-progress.js';
import { IReservesRepository } from '../../repositories/i.reserves.repository.js';
import { IReservesService } from '../i.reserves.service.js';

/** Meses da evolução: o atual e os 11 anteriores. */
const MONTHS = 12;

@Injectable()
export class ReservesService extends IReservesService {
  private readonly repository: IReservesRepository;
  private readonly accountsService: IAccountsService;
  private readonly idGenerator: IIdGenerator;
  private readonly clock: IClock;

  public constructor(
    repository: IReservesRepository,
    accountsService: IAccountsService,
    idGenerator: IIdGenerator,
    clock: IClock,
  ) {
    super();
    this.repository = repository;
    this.accountsService = accountsService;
    this.idGenerator = idGenerator;
    this.clock = clock;
  }

  public async list(): Promise<ReserveSummary[]> {
    const today = this.today();
    const current = ReferenceMonth.fromIsoDate(today);
    const [reserves, links, balances, months] = await Promise.all([
      this.repository.list(),
      this.repository.listLinks(),
      this.repository.balancesAt(today),
      this.repository.months(current.plusMonths(1 - MONTHS).toIsoDate(), current.toIsoDate()),
    ]);
    return reserves.map((reserve) => {
      const balanceCents = balances.get(reserve.id) ?? 0;
      const own = links.filter((link) => link.reserveId === reserve.id);
      // A evolução (e a projeção) começa no mês do primeiro vínculo: antes dele o saldo é zero,
      // e vincular a caixinha não é crescimento.
      const firstMonth = own
        .map((link) => ReferenceMonth.fromIsoDate(link.validFrom).toIsoDate())
        .sort()[0];
      const history = firstMonth
        ? (months.get(reserve.id) ?? []).filter((month) => month.referenceMonth >= firstMonth)
        : [];
      return {
        reserve,
        balanceCents,
        percentOfTarget: percentOfTarget(balanceCents, reserve.targetCents),
        links: own,
        months: history,
        monthsToTarget: monthsToTarget(history, balanceCents, reserve.targetCents),
      };
    });
  }

  public async create(body: CreateReserveBody, context: RequestContext): Promise<ReserveSummary> {
    const id = this.idGenerator.generate();
    await this.repository.create(id, this.data(body), context.userId);
    return this.summary(id);
  }

  public async update(
    id: string,
    body: UpdateReserveBody,
    context: RequestContext,
  ): Promise<ReserveSummary> {
    await this.getReserve(id);
    const updated = await this.repository.update(
      id,
      this.data(body),
      body.archived,
      body.updatedAt,
      context.userId,
    );
    if (!updated) throw new ConcurrentModificationException();
    return this.summary(id);
  }

  public async addLink(
    reserveId: string,
    body: AddReserveLinkBody,
    context: RequestContext,
  ): Promise<ReserveSummary> {
    const reserve = await this.getReserve(reserveId);
    if (reserve.archived) {
      throw new ValidationFailedException(['reserveId: a reserva está arquivada']);
    }
    const account = await this.accountsService.getById(body.accountId);
    if (account.type !== AccountType.INVESTMENT) {
      throw new ValidationFailedException(['accountId: só conta de investimento entra na reserva']);
    }
    if (!account.isActive()) throw new AccountArchivedException();
    this.assertShare(body);
    await this.repository.addLink(
      {
        id: this.idGenerator.generate(),
        reserveId,
        accountId: account.id,
        shareKind: body.shareKind,
        shareValue: body.shareKind === ReserveShareKind.FULL ? null : body.shareValue,
        validFrom: body.validFrom,
      },
      context.userId,
    );
    return this.summary(reserveId);
  }

  public async endLink(
    reserveId: string,
    linkId: string,
    body: EndReserveLinkBody,
    context: RequestContext,
  ): Promise<ReserveSummary> {
    const link = await this.repository.findLink(linkId);
    if (!link || link.reserveId !== reserveId) {
      throw new EntityNotFoundException('o vínculo');
    }
    if (link.validTo !== null && link.validTo <= body.validTo) {
      throw new ValidationFailedException(['validTo: o vínculo já está encerrado antes disso']);
    }
    if (body.validTo <= link.validFrom) {
      await this.repository.deleteLink(link.id);
    } else {
      await this.repository.endLink(link.id, body.validTo, context.userId);
    }
    return this.summary(reserveId);
  }

  public async progress(): Promise<ReserveProgress[]> {
    const [reserves, balances] = await Promise.all([
      this.repository.list(),
      this.repository.balancesAt(this.today()),
    ]);
    return reserves
      .filter((reserve) => !reserve.archived)
      .map((reserve) => {
        const balanceCents = balances.get(reserve.id) ?? 0;
        return {
          reserveId: reserve.id,
          name: reserve.name,
          balanceCents,
          targetCents: reserve.targetCents,
          percentOfTarget: percentOfTarget(balanceCents, reserve.targetCents),
        };
      });
  }

  public async reservesOfAccountsAt(date: string): Promise<Map<string, string[]>> {
    const [reserves, links] = await Promise.all([
      this.repository.list(),
      this.repository.listLinks(),
    ]);
    const active = new Set(reserves.filter((reserve) => !reserve.archived).map((r) => r.id));
    const byAccount = new Map<string, string[]>();
    for (const link of links) {
      if (!active.has(link.reserveId) || !isValidAt(link, date)) continue;
      byAccount.set(link.accountId, [...(byAccount.get(link.accountId) ?? []), link.reserveId]);
    }
    return byAccount;
  }

  public async names(): Promise<Map<string, string>> {
    const reserves = await this.repository.list();
    return new Map(reserves.map((reserve) => [reserve.id, reserve.name]));
  }

  private async summary(id: string): Promise<ReserveSummary> {
    const summary = (await this.list()).find((item) => item.reserve.id === id);
    if (!summary) throw new EntityNotFoundException('a reserva');
    return summary;
  }

  private async getReserve(id: string): Promise<Reserve> {
    const reserve = await this.repository.findById(id);
    if (!reserve) throw new EntityNotFoundException('a reserva');
    return reserve;
  }

  private data(body: CreateReserveBody): ReserveData {
    return {
      name: body.name.trim(),
      description: body.description?.trim() || null,
      targetCents: body.targetCents,
      targetDate: body.targetDate,
      priority: body.priority,
    };
  }

  private assertShare(body: AddReserveLinkBody): void {
    const value = body.shareValue;
    const valid =
      body.shareKind === ReserveShareKind.FULL ||
      (body.shareKind === ReserveShareKind.AMOUNT && value !== null && value > 0) ||
      (body.shareKind === ReserveShareKind.PERCENT &&
        value !== null &&
        value >= 1 &&
        value <= RESERVE_PERCENT_SCALE);
    if (!valid) {
      throw new ValidationFailedException([
        'shareValue: informe o valor (por valor) ou o percentual entre 0,01% e 100%',
      ]);
    }
  }

  private today(): string {
    return todayInSaoPaulo(this.clock.now());
  }
}

function isValidAt(link: ReserveLink, date: string): boolean {
  return link.validFrom <= date && (link.validTo === null || date < link.validTo);
}
