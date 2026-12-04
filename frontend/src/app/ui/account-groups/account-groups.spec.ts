import { AccountType } from '@financeiro/shared';
import { groupAccountsByOwner, groupAccountsByType } from './account-groups';

describe('groupAccountsByOwner', () => {
  const users = [
    { id: 'davi', name: 'Davi' },
    { id: 'josy', name: 'Josy' },
  ];
  const account = (ownerId: string | null, type: AccountType, nickname: string) => ({
    ownerId,
    type,
    nickname,
  });
  const summary = (groups: ReturnType<typeof groupAccountsByOwner>) =>
    groups.map((group) => [group.ownerName, group.accounts.map((item) => item.nickname)]);

  it('um grupo por dono, na ordem dos usuários e o casal por último', () => {
    const groups = groupAccountsByOwner(
      [
        account(null, AccountType.CHECKING, 'Conta do casal'),
        account('josy', AccountType.CHECKING, 'Conta Itaú'),
        account('davi', AccountType.CHECKING, 'Conta Itaú'),
      ],
      users,
    );
    expect(summary(groups)).toEqual([
      ['Davi', ['Conta Itaú']],
      ['Josy', ['Conta Itaú']],
      ['Casal', ['Conta do casal']],
    ]);
    expect(groups.map((group) => group.ownerId)).toEqual(['davi', 'josy', null]);
  });

  it('dentro do dono, por tipo e depois pelo apelido', () => {
    const groups = groupAccountsByOwner(
      [
        account('davi', AccountType.INVESTMENT, 'Caixinha'),
        account('davi', AccountType.CREDIT_CARD, 'Cartão Nubank'),
        account('davi', AccountType.CHECKING, 'Nubank'),
        account('davi', AccountType.CREDIT_CARD, 'Cartão Itaú'),
        account('davi', AccountType.CHECKING, 'Itaú'),
      ],
      users,
    );
    expect(summary(groups)).toEqual([
      ['Davi', ['Itaú', 'Nubank', 'Cartão Itaú', 'Cartão Nubank', 'Caixinha']],
    ]);
  });

  it('keepOrder mantém a ordem que a tela escolheu', () => {
    const groups = groupAccountsByOwner(
      [
        account('davi', AccountType.BENEFIT, 'Caju'),
        account('davi', AccountType.CHECKING, 'Nubank'),
      ],
      users,
      { keepOrder: true },
    );
    expect(summary(groups)).toEqual([['Davi', ['Caju', 'Nubank']]]);
  });

  it('dono sem conta não aparece; dono desconhecido não some', () => {
    const groups = groupAccountsByOwner(
      [account('davi', AccountType.CHECKING, 'Nubank'), account('ex', AccountType.CHECKING, 'X')],
      users,
    );
    expect(summary(groups)).toEqual([
      ['Davi', ['Nubank']],
      ['Outro dono', ['X']],
    ]);
  });

  it('sem contas, sem grupos', () => {
    expect(groupAccountsByOwner([], users)).toEqual([]);
  });
});

describe('groupAccountsByType', () => {
  const balance = (type: AccountType, nickname: string, balanceCents: number) => ({
    type,
    nickname,
    balanceCents,
  });

  it('segue a ordem do campo Tipo, ordena pelo apelido e soma cada tipo', () => {
    const groups = groupAccountsByType([
      balance(AccountType.INVESTMENT, 'Caixinha', 500),
      balance(AccountType.CREDIT_CARD, 'Cartão', -300),
      balance(AccountType.CHECKING, 'Nubank', 200),
      balance(AccountType.CHECKING, 'Itaú', 100),
    ]);
    expect(
      groups.map((group) => [
        group.label,
        group.totalCents,
        group.accounts.map((item) => item.nickname),
      ]),
    ).toEqual([
      ['Contas correntes', 300, ['Itaú', 'Nubank']],
      ['Cartões de crédito', -300, ['Cartão']],
      ['Investimentos', 500, ['Caixinha']],
    ]);
  });

  it('sem contas, sem grupos', () => {
    expect(groupAccountsByType([])).toEqual([]);
  });
});
