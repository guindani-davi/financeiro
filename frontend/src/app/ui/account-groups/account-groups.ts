import { AccountType } from '@financeiro/shared';

/** O mínimo de uma conta para agrupar num seletor. */
export interface GroupableAccount {
  readonly ownerId: string | null;
  readonly type: AccountType;
  readonly nickname: string;
}

/** Contas de um dono num seletor (vira um `<optgroup>`): só o apelido em cada opção. */
export interface AccountOwnerGroup<T> {
  /** `null` = contas do casal. */
  readonly ownerId: string | null;
  readonly ownerName: string;
  readonly accounts: readonly T[];
}

/** Ordem dos tipos dentro do dono (a mesma do campo "Tipo" e da página Contas). */
const TYPE_ORDER: readonly AccountType[] = Object.values(AccountType);

/** Título do grupo de contas de um tipo (página Contas e Início). */
export const ACCOUNT_TYPE_GROUP_LABELS: Readonly<Record<AccountType, string>> = {
  [AccountType.CHECKING]: 'Contas correntes',
  [AccountType.CREDIT_CARD]: 'Cartões de crédito',
  [AccountType.INVESTMENT]: 'Investimentos',
  [AccountType.BENEFIT]: 'Benefícios',
  [AccountType.FINANCING]: 'Financiamentos',
};

/** As contas de um tipo, com o título do grupo e a soma dos saldos. */
export interface AccountTypeBalanceGroup<T> {
  readonly type: AccountType;
  readonly label: string;
  readonly accounts: readonly T[];
  readonly totalCents: number;
}

/**
 * Separa as contas por tipo, na ordem do campo "Tipo", e dentro do tipo pelo apelido. Tipos sem
 * conta não aparecem.
 */
export function groupAccountsByType<
  T extends {
    readonly type: AccountType;
    readonly nickname: string;
    readonly balanceCents: number;
  },
>(accounts: readonly T[]): AccountTypeBalanceGroup<T>[] {
  return TYPE_ORDER.map((type) => {
    const ofType = accounts
      .filter((account) => account.type === type)
      .sort((a, b) => a.nickname.localeCompare(b.nickname, 'pt-BR'));
    return {
      type,
      label: ACCOUNT_TYPE_GROUP_LABELS[type],
      accounts: ofType,
      totalCents: ofType.reduce((sum, account) => sum + account.balanceCents, 0),
    };
  }).filter((group) => group.accounts.length > 0);
}

/**
 * Agrupa as contas por dono, como na página Contas: os usuários na ordem em que vieram e o casal
 * por último. Dentro do dono, por tipo e depois pelo apelido; com `keepOrder`, na ordem em que
 * vieram (quando a tela já ordena de propósito). Donos sem conta não aparecem.
 */
export function groupAccountsByOwner<T extends GroupableAccount>(
  accounts: readonly T[],
  users: readonly { readonly id: string; readonly name: string }[],
  { keepOrder = false }: { keepOrder?: boolean } = {},
): AccountOwnerGroup<T>[] {
  const sorted = keepOrder
    ? [...accounts]
    : [...accounts].sort(
        (a, b) =>
          TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) ||
          a.nickname.localeCompare(b.nickname, 'pt-BR'),
      );
  const known = new Set<string | null>([...users.map((user) => user.id), null]);
  const owners: { id: string | null; name: string }[] = [
    ...users,
    // Dono que a lista de usuários não traz (não deveria acontecer): as contas não somem.
    ...[...new Set(sorted.map((account) => account.ownerId))]
      .filter((id) => !known.has(id))
      .map((id) => ({ id, name: 'Outro dono' })),
    { id: null, name: 'Casal' },
  ];
  return owners
    .map((owner) => ({
      ownerId: owner.id,
      ownerName: owner.name,
      accounts: sorted.filter((account) => account.ownerId === owner.id),
    }))
    .filter((group) => group.accounts.length > 0);
}
