import { AccountType, type HistoryEvent, HistoryKind } from '@financeiro/shared';
import { Injectable } from '@nestjs/common';
import { IAccountsService } from '../../../accounts/services/i.accounts.service.js';
import type { RequestContext } from '../../../auth/models/request-context.js';
import { ICategoriesService } from '../../../categories/services/i.categories.service.js';
import { EntityNotFoundException } from '../../../common/exceptions/domain/implementations/entity-not-found/entity-not-found.exception.js';
import { IReservesService } from '../../../reserves/services/i.reserves.service.js';
import { ITransactionsService } from '../../../transactions/services/i.transactions.service.js';
import { IUsersService } from '../../../users/services/i.users.service.js';
import { type AuditRow, historyEvents } from '../../policies/history-events.js';
import { type HistoryTarget, IHistoryRepository } from '../../repositories/i.history.repository.js';
import { IHistoryService } from '../i.history.service.js';

interface Plan {
  readonly targets: HistoryTarget[];
  readonly roots: ReadonlySet<string>;
  /** Linhas que quem vê não pode ver (G37) saem; campos podem ser escondidos. */
  readonly redact?: (rows: AuditRow[]) => AuditRow[];
}

@Injectable()
export class HistoryService extends IHistoryService {
  private readonly repository: IHistoryRepository;
  private readonly transactionsService: ITransactionsService;
  private readonly accountsService: IAccountsService;
  private readonly categoriesService: ICategoriesService;
  private readonly reservesService: IReservesService;
  private readonly usersService: IUsersService;

  public constructor(
    repository: IHistoryRepository,
    transactionsService: ITransactionsService,
    accountsService: IAccountsService,
    categoriesService: ICategoriesService,
    reservesService: IReservesService,
    usersService: IUsersService,
  ) {
    super();
    this.repository = repository;
    this.transactionsService = transactionsService;
    this.accountsService = accountsService;
    this.categoriesService = categoriesService;
    this.reservesService = reservesService;
    this.usersService = usersService;
  }

  public async history(
    kind: HistoryKind,
    id: string,
    context: RequestContext,
  ): Promise<HistoryEvent[]> {
    const [categories, accounts, users] = await Promise.all([
      this.categoriesService.listTree(),
      this.accountsService.list(),
      this.usersService.listActiveSafe(),
    ]);
    const subcategories = new Map(
      categories.flatMap((category) => category.subcategories.map((sub) => [sub.id, sub] as const)),
    );
    const plan = await this.plan(kind, id, context, (subcategoryId) =>
      Boolean(subcategories.get(subcategoryId)?.isPrivate),
    );
    const rows = await this.repository.history(plan.targets);
    return historyEvents(plan.redact ? plan.redact(rows) : rows, plan.roots, {
      userName: (userId) => users.find((user) => user.id === userId)?.name ?? null,
      accountName: (accountId) =>
        accounts.find((account) => account.id === accountId)?.nickname ?? 'Conta',
      subcategoryName: (subcategoryId) => subcategories.get(subcategoryId)?.name ?? 'Subcategoria',
    });
  }

  /** O que buscar para cada tipo de registro, depois de conferir que a pessoa o vê. */
  private async plan(
    kind: HistoryKind,
    id: string,
    context: RequestContext,
    isPrivate: (subcategoryId: string) => boolean,
  ): Promise<Plan> {
    switch (kind) {
      case HistoryKind.TRANSACTION: {
        const transaction = await this.transactionsService.getVisible(id, context);
        const account = await this.accountsService.getById(transaction.accountId);
        const othersAccount = account.ownerId !== null && account.ownerId !== context.userId;
        return {
          targets: [
            { table_name: 'transactions', id },
            { table_name: 'transaction_items', parent: 'transaction_id', id },
          ],
          roots: new Set(['transactions']),
          ...(othersAccount && { redact: (rows) => redactPrivateItems(rows, isPrivate) }),
        };
      }
      case HistoryKind.TRANSFER:
        return {
          targets: [{ table_name: 'transactions', parent: 'transfer_id', id }],
          roots: new Set(['transactions']),
        };
      case HistoryKind.ACCOUNT:
        await this.accountsService.getById(id);
        return { targets: [{ table_name: 'accounts', id }], roots: new Set(['accounts']) };
      case HistoryKind.RESERVE:
        if (!(await this.reservesService.names()).has(id)) {
          throw new EntityNotFoundException('a reserva');
        }
        return {
          targets: [
            { table_name: 'reserves', id },
            { table_name: 'reserve_accounts', parent: 'reserve_id', id },
          ],
          roots: new Set(['reserves']),
        };
      case HistoryKind.INVESTMENT:
        await this.accountOfType(id, AccountType.INVESTMENT);
        return {
          targets: [
            { table_name: 'investment_movements', parent: 'account_id', id },
            { table_name: 'investment_snapshots', parent: 'account_id', id },
          ],
          roots: new Set(),
        };
      case HistoryKind.FINANCING: {
        await this.accountOfType(id, AccountType.FINANCING);
        const contractId = await this.repository.contractIdOf(id);
        return {
          targets: [
            { table_name: 'financing_contracts', parent: 'account_id', id },
            ...(contractId
              ? [
                  { table_name: 'financing_installments', parent: 'contract_id', id: contractId },
                  { table_name: 'financing_prepayments', parent: 'contract_id', id: contractId },
                ]
              : []),
          ],
          roots: new Set(),
        };
      }
    }
  }

  private async accountOfType(id: string, type: AccountType): Promise<void> {
    const account = await this.accountsService.getById(id);
    if (account.type !== type) throw new EntityNotFoundException('o registro');
  }
}

/**
 * Lançamento na conta do outro (G37): os itens da mesada saem e, se houve algum, o valor do
 * lançamento também (ele somaria a parte privada).
 */
function redactPrivateItems(
  rows: AuditRow[],
  isPrivate: (subcategoryId: string) => boolean,
): AuditRow[] {
  const privateItem = (row: AuditRow) =>
    row.tableName === 'transaction_items' &&
    [row.oldData?.['subcategory_id'], row.newData?.['subcategory_id']].some(
      (value) => typeof value === 'string' && isPrivate(value),
    );
  const hadPrivate = rows.some(privateItem);
  return rows
    .filter((row) => !privateItem(row))
    .map((row) => {
      if (!hadPrivate || row.tableName !== 'transactions') return row;
      const strip = (data: AuditRow['oldData']) => {
        if (!data) return data;
        const { amount_cents: _amount, ...rest } = data;
        return rest;
      };
      return { ...row, oldData: strip(row.oldData), newData: strip(row.newData) };
    });
}
