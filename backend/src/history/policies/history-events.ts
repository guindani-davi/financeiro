import { Money, HistoryAction, type HistoryChange, type HistoryEvent } from '@financeiro/shared';

/** Linha de `get_record_history`. */
export interface AuditRow {
  readonly id: number;
  readonly tableName: string;
  readonly recordId: string;
  readonly operation: 'insert' | 'update' | 'delete';
  readonly userId: string | null;
  readonly occurredAt: string;
  readonly oldData: Readonly<Record<string, unknown>> | null;
  readonly newData: Readonly<Record<string, unknown>> | null;
}

/** Nomes para trocar os ids por algo legível. */
export interface HistoryLookups {
  readonly userName: (id: string) => string | null;
  readonly accountName: (id: string) => string;
  readonly subcategoryName: (id: string) => string;
}

type Format =
  | 'text'
  | 'money'
  | 'date'
  | 'month'
  | 'int'
  | 'account'
  | 'subcategory'
  | 'owner'
  | 'rate'
  | { readonly labels: Readonly<Record<string, string>> };

interface FieldSpec {
  readonly column: string;
  readonly label: string;
  readonly format: Format;
}

interface TableSpec {
  /** Com artigo: "o lançamento". */
  readonly entity: string;
  readonly fields: readonly FieldSpec[];
  /** Nome curto de um filho na lista de mudanças (ex.: "Item Mercado"). */
  readonly title?: (row: Readonly<Record<string, unknown>>, format: Formatter) => string;
}

type Formatter = (value: unknown, format: Format) => string | null;

const TYPE_LABELS = {
  expense: 'Despesa',
  income: 'Receita',
  transfer: 'Transferência',
  adjustment: 'Ajuste',
  card_bill_payment: 'Pagamento de fatura',
  investment_deposit: 'Aplicação',
  investment_withdrawal: 'Resgate',
  refund: 'Reembolso',
};
const ACCOUNT_TYPE_LABELS = {
  checking: 'Conta corrente',
  credit_card: 'Cartão de crédito',
  investment: 'Investimento',
  benefit: 'Benefício',
  financing: 'Financiamento',
};
const MOVEMENT_LABELS = { deposit: 'Aporte', withdrawal: 'Resgate', adjustment: 'Ajuste' };
const SHARE_LABELS = { full: 'inteira', amount: 'valor fixo', percent: 'percentual' };
const MODE_LABELS = { reduce_term: 'reduzir o prazo', reduce_installment: 'reduzir a parcela' };

const f = (column: string, label: string, format: Format): FieldSpec => ({ column, label, format });

/** Tabelas do histórico (04, seção 21.3): só os campos que fazem sentido para quem lê. */
export const HISTORY_TABLES: Readonly<Record<string, TableSpec>> = {
  transactions: {
    entity: 'o lançamento',
    fields: [
      f('description', 'Descrição', 'text'),
      f('amount_cents', 'Valor', 'money'),
      f('transaction_date', 'Data', 'date'),
      f('reference_month', 'Competência', 'month'),
      f('account_id', 'Conta', 'account'),
      f('type', 'Tipo', { labels: TYPE_LABELS }),
    ],
  },
  transaction_items: {
    entity: 'o item',
    fields: [
      f('subcategory_id', 'Subcategoria', 'subcategory'),
      f('amount_cents', 'Valor', 'money'),
      f('notes', 'Observação', 'text'),
    ],
    title: (row, format) => `Item ${format(row['subcategory_id'], 'subcategory') ?? ''}`.trim(),
  },
  accounts: {
    entity: 'a conta',
    fields: [
      f('nickname', 'Apelido', 'text'),
      f('type', 'Tipo', { labels: ACCOUNT_TYPE_LABELS }),
      f('owner_id', 'Dono', 'owner'),
      f('opening_balance_cents', 'Saldo inicial', 'money'),
      f('opening_balance_date', 'Data do saldo inicial', 'date'),
      f('closing_day', 'Dia do fechamento', 'int'),
      f('due_day', 'Dia do vencimento', 'int'),
    ],
  },
  reserves: {
    entity: 'a reserva',
    fields: [
      f('name', 'Nome', 'text'),
      f('description', 'Descrição', 'text'),
      f('target_cents', 'Alvo', 'money'),
      f('target_date', 'Data do alvo', 'date'),
      f('priority', 'Prioridade', 'int'),
    ],
  },
  reserve_accounts: {
    entity: 'o vínculo',
    fields: [
      f('share_kind', 'Parte', { labels: SHARE_LABELS }),
      f('valid_from', 'A partir de', 'date'),
      f('valid_to', 'Até', 'date'),
    ],
    title: (row, format) => `Vínculo ${format(row['account_id'], 'account') ?? ''}`.trim(),
  },
  investment_movements: {
    entity: 'o movimento',
    fields: [
      f('kind', 'Tipo', { labels: MOVEMENT_LABELS }),
      f('movement_date', 'Data', 'date'),
      f('gross_cents', 'Valor (bruto)', 'money'),
      f('income_tax_cents', 'IR', 'money'),
      f('iof_cents', 'IOF', 'money'),
      f('description', 'Descrição', 'text'),
    ],
    title: (row, format) =>
      `${format(row['kind'], { labels: MOVEMENT_LABELS }) ?? 'Movimento'} de ${format(row['movement_date'], 'date') ?? ''}`,
  },
  investment_snapshots: {
    entity: 'o retrato',
    fields: [f('balance_cents', 'Saldo', 'money')],
    title: (row, format) => `Retrato de ${format(row['snapshot_date'], 'date') ?? ''}`,
  },
  financing_contracts: {
    entity: 'o contrato',
    fields: [
      f('principal_cents', 'Valor financiado', 'money'),
      f('contract_date', 'Data do contrato', 'date'),
      f('annual_rate_bp', 'Taxa anual', 'rate'),
      f('term_months', 'Prazo (meses)', 'int'),
      f('initial_balance_cents', 'Saldo devedor inicial', 'money'),
      f('first_installment_number', 'Primeira parcela acompanhada', 'int'),
      f('first_due_date', 'Vencimento dela', 'date'),
    ],
    title: () => 'Contrato',
  },
  financing_installments: {
    entity: 'a parcela',
    fields: [
      f('due_date', 'Vencimento', 'date'),
      f('total_cents', 'Total', 'money'),
      f('amortization_cents', 'Amortização', 'money'),
      f('interest_cents', 'Juros', 'money'),
      f('insurance_cents', 'Seguros', 'money'),
      f('fees_cents', 'Taxas', 'money'),
      f('paid_on', 'Paga em', 'date'),
    ],
    title: (row) => `Parcela ${String(row['number'] ?? '')}`,
  },
  financing_prepayments: {
    entity: 'a amortização extra',
    fields: [
      f('prepaid_on', 'Data', 'date'),
      f('amount_cents', 'Valor', 'money'),
      f('mode', 'Modalidade', { labels: MODE_LABELS }),
      f('reported_balance_cents', 'Saldo informado', 'money'),
    ],
    title: (row, format) => `Amortização extra de ${format(row['prepaid_on'], 'date') ?? ''}`,
  },
};

/** `AAAA-MM-DD` → `dd/mm/aaaa`. */
function date(value: string): string {
  const [year, month, day] = value.slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
}

function formatter(lookups: HistoryLookups): Formatter {
  return (value, format) => {
    if (value === null || value === undefined || value === '') {
      return format === 'owner' ? 'Casal' : null;
    }
    if (typeof format === 'object') return format.labels[String(value)] ?? String(value);
    switch (format) {
      case 'money':
        return Money.fromCents(Number(value)).format();
      case 'date':
        return date(String(value));
      case 'month':
        return date(String(value)).slice(3);
      case 'account':
        return lookups.accountName(String(value));
      case 'subcategory':
        return lookups.subcategoryName(String(value));
      case 'owner':
        return lookups.userName(String(value)) ?? 'Outro';
      case 'rate':
        return `${(Number(value) / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}% a.a.`;
      default:
        return String(value);
    }
  };
}

const isArchive = (row: AuditRow) =>
  row.operation === 'update' && !row.oldData?.['archived_at'] && !!row.newData?.['archived_at'];
const isRestore = (row: AuditRow) =>
  row.operation === 'update' && !!row.oldData?.['archived_at'] && !row.newData?.['archived_at'];

/** As mudanças de uma linha: o registro principal mostra campo a campo; o filho, pelo título. */
function changesOf(row: AuditRow, isRoot: boolean, format: Formatter): HistoryChange[] {
  const spec = HISTORY_TABLES[row.tableName];
  if (!spec) return [];
  // Na alteração, o título é o de antes ("Item Mercado · Subcategoria: Mercado → Delivery").
  const data =
    (row.operation === 'update' ? (row.oldData ?? row.newData) : (row.newData ?? row.oldData)) ??
    {};
  const title = spec.title?.(data, format) ?? '';
  const summary = (state: Readonly<Record<string, unknown>>) =>
    spec.fields
      .map((field) => {
        const value = format(state[field.column], field.format);
        return value === null ? null : `${field.label}: ${value}`;
      })
      .filter((part): part is string => part !== null)
      .join(' · ');

  if (row.operation === 'delete' || isArchive(row)) {
    return isRoot ? [] : [{ subject: title, before: summary(row.oldData ?? {}), after: null }];
  }
  if (row.operation === 'insert' || isRestore(row)) {
    if (!isRoot) return [{ subject: title, before: null, after: summary(row.newData ?? {}) }];
    return spec.fields
      .map((field) => ({
        subject: field.label,
        before: null,
        after: format(row.newData?.[field.column], field.format),
      }))
      .filter((change) => change.after !== null);
  }
  return spec.fields
    .filter(
      (field) =>
        JSON.stringify(row.oldData?.[field.column] ?? null) !==
        JSON.stringify(row.newData?.[field.column] ?? null),
    )
    .map((field) => ({
      subject: isRoot || !title ? field.label : `${title} · ${field.label}`,
      before: format(row.oldData?.[field.column], field.format),
      after: format(row.newData?.[field.column], field.format),
    }));
}

/**
 * A edição regrava os filhos (exclui e insere de novo com o mesmo id): o par vira uma alteração
 * só, que some se nada mudou.
 */
function mergeRewrites(group: readonly AuditRow[]): AuditRow[] {
  const merged: AuditRow[] = [];
  const used = new Set<number>();
  for (const row of group) {
    if (used.has(row.id)) continue;
    const pair =
      row.operation === 'delete' || row.operation === 'insert'
        ? group.find(
            (other) =>
              !used.has(other.id) &&
              other.id !== row.id &&
              other.tableName === row.tableName &&
              other.recordId === row.recordId &&
              other.operation === (row.operation === 'delete' ? 'insert' : 'delete'),
          )
        : undefined;
    if (!pair) {
      merged.push(row);
      continue;
    }
    used.add(pair.id);
    const [deleted, inserted] = row.operation === 'delete' ? [row, pair] : [pair, row];
    merged.push({
      ...inserted,
      id: Math.min(row.id, pair.id),
      operation: 'update',
      oldData: deleted.oldData,
      newData: inserted.newData,
    });
  }
  return merged;
}

/**
 * Eventos do histórico (UC-63): junta as linhas gravadas no mesmo momento (uma gravação mexe no
 * lançamento e nos itens, numa transação só) e descreve cada uma em português. Quem fez é quem
 * gravou o registro principal (a exclusão de um filho fica com o `updated_by` antigo dele). A
 * ação do evento é a do registro principal (`rootTables`); sem ele, "alterou". Eventos sem
 * nenhuma mudança visível somem.
 */
export function historyEvents(
  rows: readonly AuditRow[],
  rootTables: ReadonlySet<string>,
  lookups: HistoryLookups,
): HistoryEvent[] {
  const format = formatter(lookups);
  const groups: AuditRow[][] = [];
  for (const row of rows) {
    const last = groups.at(-1);
    if (last && last[0]!.occurredAt === row.occurredAt) {
      last.push(row);
    } else {
      groups.push([row]);
    }
  }
  return groups
    .map((rawGroup): HistoryEvent => {
      const group = mergeRewrites(rawGroup);
      // Dentro do evento, o principal primeiro e na ordem em que aconteceu.
      const ordered = [...group].sort(
        (a, b) =>
          Number(rootTables.has(b.tableName)) - Number(rootTables.has(a.tableName)) || a.id - b.id,
      );
      const root = ordered.find((row) => rootTables.has(row.tableName));
      // Sem registro principal (caixinha, financiamento): se tudo foi incluído, "criou"; se tudo
      // saiu, "excluiu"; senão, "alterou".
      const action = !root
        ? group.every((row) => row.operation === 'insert')
          ? HistoryAction.CREATED
          : group.every((row) => row.operation === 'delete' || isArchive(row))
            ? HistoryAction.DELETED
            : HistoryAction.UPDATED
        : root.operation === 'insert'
          ? HistoryAction.CREATED
          : root.operation === 'delete' || isArchive(root)
            ? HistoryAction.DELETED
            : isRestore(root)
              ? HistoryAction.RESTORED
              : HistoryAction.UPDATED;
      const author = root ?? group.find((row) => row.operation !== 'delete') ?? group[0]!;
      const userId = author.userId;
      return {
        occurredAt: group[0]!.occurredAt,
        userName: userId ? lookups.userName(userId) : null,
        action,
        changes: ordered.flatMap((row) => changesOf(row, rootTables.has(row.tableName), format)),
      };
    })
    .filter(
      (event) =>
        event.changes.length > 0 ||
        event.action === HistoryAction.DELETED ||
        event.action === HistoryAction.RESTORED,
    );
}
