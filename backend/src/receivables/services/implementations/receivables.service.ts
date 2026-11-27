import type {
  CreateWriteOffBody,
  PersonReceivableDetail,
  ReceivablesSummary,
} from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { IClock } from '../../../clock/i.clock.js';
import { ConcurrentModificationException } from '../../../common/exceptions/domain/implementations/concurrent-modification/concurrent-modification.exception.js';
import { EntityNotFoundException } from '../../../common/exceptions/domain/implementations/entity-not-found/entity-not-found.exception.js';
import { IIdGenerator } from '../../../ids/i.id-generator.js';
import { IPeopleService } from '../../../people/services/i.people.service.js';
import { IRefundsRepository } from '../../../refunds/repositories/i.refunds.repository.js';
import { IRefundsService } from '../../../refunds/services/i.refunds.service.js';
import { RefundWriteOffInvalidException } from '../../exceptions/refund-write-off-invalid/refund-write-off-invalid.exception.js';
import { summarize, toReceivable } from '../../policies/receivables.js';
import { IReceivablesRepository } from '../../repositories/i.receivables.repository.js';
import { IReceivablesService } from '../i.receivables.service.js';

@Injectable()
export class ReceivablesService extends IReceivablesService {
  private readonly repository: IReceivablesRepository;
  private readonly refundsRepository: IRefundsRepository;
  private readonly refundsService: IRefundsService;
  private readonly peopleService: IPeopleService;
  private readonly idGenerator: IIdGenerator;
  private readonly clock: IClock;

  public constructor(
    repository: IReceivablesRepository,
    refundsRepository: IRefundsRepository,
    refundsService: IRefundsService,
    peopleService: IPeopleService,
    idGenerator: IIdGenerator,
    clock: IClock,
  ) {
    super();
    this.repository = repository;
    this.refundsRepository = refundsRepository;
    this.refundsService = refundsService;
    this.peopleService = peopleService;
    this.idGenerator = idGenerator;
    this.clock = clock;
  }

  public async summary(): Promise<ReceivablesSummary> {
    const [people, rows] = await Promise.all([
      this.peopleService.list(),
      this.repository.receivables(),
    ]);
    return summarize(people, rows);
  }

  public async detail(personId: string): Promise<PersonReceivableDetail> {
    const [person] = await this.peopleService.findByIds([personId]);
    if (!person) throw new EntityNotFoundException('a pessoa');
    const [rows, openShares, writeOffs, refunds] = await Promise.all([
      this.repository.receivables(),
      this.refundsRepository.openShares(personId),
      this.repository.writeOffs(personId),
      this.repository.refunds(personId),
    ]);
    return {
      receivable: toReceivable(
        person,
        rows.find((row) => row.personId === personId),
      ),
      openShares,
      writeOffs,
      refunds,
    };
  }

  public async createWriteOff(
    body: CreateWriteOffBody,
    context: RequestContext,
  ): Promise<PersonReceivableDetail> {
    // A parte precisa estar em aberto; o banco confere o valor e a subcategoria.
    const share = (await this.refundsRepository.openShares(null)).find(
      (candidate) => candidate.splitShareId === body.splitShareId,
    );
    if (!share) throw new RefundWriteOffInvalidException();
    await this.repository.createWriteOff(
      this.idGenerator.generate(),
      { ...body, reason: body.reason?.trim() || null },
      { at: this.clock.nowIso(), by: context.userId },
    );
    return this.detail(share.personId);
  }

  public async undoWriteOff(id: string, updatedAt: string, context: RequestContext): Promise<void> {
    const archived = await this.repository.archiveWriteOff(id, updatedAt, {
      at: this.clock.nowIso(),
      by: context.userId,
    });
    if (!archived) throw new ConcurrentModificationException();
  }

  public applyCredit(personId: string, context: RequestContext): Promise<number> {
    return this.refundsService.applyCredit(personId, context);
  }
}
