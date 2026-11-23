import { AccountType, DomainExceptionCode, Institution } from '@financeiro/shared';
import { RequestContext } from '../../../auth/models/request-context.js';
import type { DomainException } from '../../../common/exceptions/domain/domain.exception.js';
import {
  FakeAccountsRepository,
  FakeClock,
  FakeInstitutionsService,
  FakeUsersService,
  SequentialIdGenerator,
} from '../../../testing/fakes.js';
import { User } from '../../../users/models/user.model.js';
import { AccountsService } from './accounts.service.js';

const ACTIVE_INSTITUTION = 'inst-active';
const ARCHIVED_INSTITUTION = 'inst-archived';
const context = new RequestContext('user-1');

async function codeOf(promise: Promise<unknown>): Promise<DomainExceptionCode> {
  try {
    await promise;
  } catch (error) {
    return (error as DomainException).code;
  }
  throw new Error('era esperado um erro');
}

describe('AccountsService', () => {
  let repository: FakeAccountsRepository;
  let service: AccountsService;

  const body = {
    ownerId: 'user-1' as string | null,
    institutionId: ACTIVE_INSTITUTION,
    type: AccountType.CHECKING,
    nickname: '  Conta Itaú  ',
    openingBalanceCents: 12_345,
    openingBalanceDate: '2026-11-01',
  };

  beforeEach(() => {
    const institutions = new FakeInstitutionsService();
    institutions.institutions.push(
      new Institution(ACTIVE_INSTITUTION, 'Itaú', null, '2026-11-22T12:00:00.000Z'),
      new Institution(
        ARCHIVED_INSTITUTION,
        'Banco antigo',
        '2026-11-01T00:00:00.000Z',
        '2026-11-22T12:00:00.000Z',
      ),
    );
    const users = new FakeUsersService();
    users.users.push(
      new User('user-1', 'Davi', 'davi@example.com', 'x', null),
      new User('user-gone', 'Antigo', 'antigo@example.com', 'x', new Date('2026-01-01')),
    );
    repository = new FakeAccountsRepository();
    service = new AccountsService(
      repository,
      institutions,
      users,
      new SequentialIdGenerator(),
      new FakeClock(),
    );
  });

  it('cria a conta com o apelido sem espaços nas pontas e saldo = saldo inicial', async () => {
    const account = await service.create(body, context);
    expect(account.nickname).toBe('Conta Itaú');
    expect(account.balanceCents).toBe(12_345);
    expect(account.isActive()).toBe(true);
  });

  it('aceita conta do casal (sem dono)', async () => {
    const account = await service.create({ ...body, ownerId: null }, context);
    expect(account.isShared()).toBe(true);
  });

  it('recusa dono que não é usuário ativo', async () => {
    expect(await codeOf(service.create({ ...body, ownerId: 'user-gone' }, context))).toBe(
      DomainExceptionCode.ACCOUNT_OWNER_INVALID,
    );
    expect(await codeOf(service.create({ ...body, ownerId: 'nobody' }, context))).toBe(
      DomainExceptionCode.ACCOUNT_OWNER_INVALID,
    );
  });

  it('recusa instituição arquivada ou inexistente', async () => {
    expect(
      await codeOf(service.create({ ...body, institutionId: ARCHIVED_INSTITUTION }, context)),
    ).toBe(DomainExceptionCode.INSTITUTION_ARCHIVED);
    expect(await codeOf(service.create({ ...body, institutionId: 'missing' }, context))).toBe(
      DomainExceptionCode.ENTITY_NOT_FOUND,
    );
  });

  it('arquiva e reativa', async () => {
    const created = await service.create(body, context);
    const archived = await service.update(
      created.id,
      { archived: true, updatedAt: created.updatedAt },
      context,
    );
    expect(archived.isActive()).toBe(false);

    const restored = await service.update(
      created.id,
      { archived: false, updatedAt: archived.updatedAt },
      context,
    );
    expect(restored.isActive()).toBe(true);
  });

  it('mantém a instituição atual mesmo que tenha sido arquivada depois', async () => {
    const created = await service.create(body, context);
    const updated = await service.update(
      created.id,
      { institutionId: ACTIVE_INSTITUTION, nickname: 'Outra', updatedAt: created.updatedAt },
      context,
    );
    expect(updated.nickname).toBe('Outra');
  });

  it('responde conflito quando outra pessoa alterou antes (updatedAt antigo)', async () => {
    const created = await service.create(body, context);
    await service.update(
      created.id,
      { nickname: 'Primeira', updatedAt: created.updatedAt },
      context,
    );

    expect(
      await codeOf(
        service.update(created.id, { nickname: 'Segunda', updatedAt: created.updatedAt }, context),
      ),
    ).toBe(DomainExceptionCode.CONCURRENT_MODIFICATION);
  });

  it('com lançamentos, dono e tipo não mudam e a data do saldo não passa do mais antigo', async () => {
    const created = await service.create(body, context);
    repository.transactionDates.set(created.id, ['2026-11-05', '2026-11-20']);

    expect(
      await codeOf(
        service.update(created.id, { ownerId: null, updatedAt: created.updatedAt }, context),
      ),
    ).toBe(DomainExceptionCode.ACCOUNT_HAS_TRANSACTIONS);
    expect(
      await codeOf(
        service.update(
          created.id,
          { type: AccountType.INVESTMENT, updatedAt: created.updatedAt },
          context,
        ),
      ),
    ).toBe(DomainExceptionCode.ACCOUNT_HAS_TRANSACTIONS);
    expect(
      await codeOf(
        service.update(
          created.id,
          { openingBalanceDate: '2026-11-10', updatedAt: created.updatedAt },
          context,
        ),
      ),
    ).toBe(DomainExceptionCode.TRANSACTION_BEFORE_OPENING_BALANCE);

    const renamed = await service.update(
      created.id,
      { nickname: 'Outro nome', openingBalanceDate: '2026-11-05', updatedAt: created.updatedAt },
      context,
    );
    expect(renamed.nickname).toBe('Outro nome');
  });

  it('responde 404 para conta inexistente', async () => {
    expect(
      await codeOf(service.update('missing', { updatedAt: '2026-11-22T12:00:00.000Z' }, context)),
    ).toBe(DomainExceptionCode.ENTITY_NOT_FOUND);
  });
});
