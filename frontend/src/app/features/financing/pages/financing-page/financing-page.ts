import { DatePipe } from '@angular/common';
import { Component, computed, inject, type OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  type Account,
  type SafeUser,
  AccountType,
  type FinancingInstallment,
  type FinancingPaymentCandidate,
  type FinancingPrepayment,
  FinancingPrepaymentMode,
  type FinancingSummary,
  HistoryKind,
} from '@financeiro/shared';
import { firstValueFrom } from 'rxjs';
import { MoneyPipe } from '../../../../core/formatting/money.pipe';
import { errorMessageOf } from '../../../../core/http/api-error';
import { WealthNav } from '../../../../layout/wealth-nav/wealth-nav';
import { MoneyInput } from '../../../../ui/money-input/money-input';
import { todayInSaoPaulo } from '../../../investments/investment-labels';
import { FinancingApi } from '../../data/financing.api';
import { RecordHistory } from '../../../history/record-history';
import { ConfirmService } from '../../../../ui/confirm-dialog/confirm.service';
import { groupAccountsByOwner } from '../../../../ui/account-groups/account-groups';

type Panel = 'contract' | 'installment' | 'prepayment' | null;

export const MODE_LABELS: Readonly<Record<FinancingPrepaymentMode, string>> = {
  [FinancingPrepaymentMode.REDUCE_TERM]: 'reduzir o prazo',
  [FinancingPrepaymentMode.REDUCE_INSTALLMENT]: 'reduzir a parcela',
};

/** "9,5" → 950 (centésimos de ponto); inválido, `null`. */
export function parseRate(text: string): number | null {
  const value = Number(text.trim().replace(',', '.'));
  if (!Number.isFinite(value) || value < 0 || value > 100) return null;
  return Math.round(value * 100);
}

/**
 * Patrimônio › Financiamento (UC-55, UC-56): contrato, saldo devedor (G33), parcelas do boleto
 * ligadas ao pagamento, amortizações extras e a projeção SAC.
 */
@Component({
  selector: 'app-financing-page',
  imports: [RecordHistory, RouterLink, MoneyPipe, MoneyInput, DatePipe, WealthNav],
  templateUrl: './financing-page.html',
})
export class FinancingPage implements OnInit {
  private readonly confirm = inject(ConfirmService);
  protected readonly HistoryKind = HistoryKind;
  private readonly api = inject(FinancingApi);
  protected readonly Mode = FinancingPrepaymentMode;
  protected readonly modeLabels = MODE_LABELS;

  protected readonly accounts = signal<Account[]>([]);
  private readonly users = signal<SafeUser[]>([]);
  protected readonly accountId = signal('');
  protected readonly data = signal<FinancingSummary | null>(null);
  protected readonly loaded = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly panel = signal<Panel>(null);

  // Contrato
  protected readonly principalCents = signal<number | null>(null);
  protected readonly contractDate = signal('');
  protected readonly rate = signal('');
  protected readonly termMonths = signal(360);
  protected readonly initialBalanceCents = signal<number | null>(null);
  protected readonly firstNumber = signal(1);
  protected readonly firstDueDate = signal('');

  // Parcela
  protected readonly editingInstallmentId = signal<string | null>(null);
  protected readonly number = signal(1);
  protected readonly dueDate = signal('');
  protected readonly amortizationCents = signal<number | null>(null);
  protected readonly interestCents = signal<number | null>(null);
  protected readonly insuranceCents = signal<number | null>(null);
  protected readonly feesCents = signal<number | null>(null);
  protected readonly paidOn = signal('');
  protected readonly transactionId = signal('');
  protected readonly candidates = signal<FinancingPaymentCandidate[]>([]);

  // Amortização extra
  protected readonly prepaidOn = signal(todayInSaoPaulo());
  protected readonly prepaymentCents = signal<number | null>(null);
  protected readonly mode = signal<FinancingPrepaymentMode>(FinancingPrepaymentMode.REDUCE_TERM);
  protected readonly reportedCents = signal<number | null>(null);
  protected readonly counterpartId = signal('');

  protected readonly financingAccounts = computed(() =>
    this.accounts().filter(
      (account) => account.type === AccountType.FINANCING && account.archivedAt === null,
    ),
  );
  protected readonly checkingAccounts = computed(() =>
    this.accounts().filter(
      (account) => account.type === AccountType.CHECKING && account.archivedAt === null,
    ),
  ); /** As correntes por dono, como nos outros seletores de conta. */
  protected readonly checkingGroups = computed(() =>
    groupAccountsByOwner(this.checkingAccounts(), this.users()),
  );

  protected readonly installmentTotal = computed(
    () =>
      (this.amortizationCents() ?? 0) +
      (this.interestCents() ?? 0) +
      (this.insuranceCents() ?? 0) +
      (this.feesCents() ?? 0),
  );

  public async ngOnInit(): Promise<void> {
    try {
      const [accounts, users] = await Promise.all([
        firstValueFrom(this.api.listAccounts()),
        firstValueFrom(this.api.listUsers()),
      ]);
      this.accounts.set(accounts);
      this.users.set(users);
      const first = this.financingAccounts()[0];
      if (first) await this.select(first.id);
      this.loaded.set(true);
    } catch (error) {
      this.error.set(errorMessageOf(error));
    }
  }

  protected accountName(id: string | null): string {
    return this.accounts().find((account) => account.id === id)?.nickname ?? '';
  }

  protected formatRate(bp: number): string {
    return (bp / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
  }

  protected async select(accountId: string): Promise<void> {
    this.accountId.set(accountId);
    this.panel.set(null);
    this.data.set(await firstValueFrom(this.api.summary(accountId)));
  }

  protected open(panel: Panel): void {
    this.formError.set(null);
    if (this.panel() === panel) {
      this.panel.set(null);
      return;
    }
    if (panel === 'contract') this.fillContract();
    if (panel === 'installment') this.fillInstallment(null);
    if (panel === 'prepayment' && !this.counterpartId()) {
      this.counterpartId.set(this.checkingGroups()[0]?.accounts[0]?.id ?? '');
    }
    this.panel.set(panel);
  }

  protected editInstallment(installment: FinancingInstallment): void {
    this.formError.set(null);
    this.fillInstallment(installment);
    this.panel.set('installment');
  }

  protected saveContract(): Promise<void> {
    const rate = parseRate(this.rate());
    const principal = this.principalCents();
    const initial = this.initialBalanceCents();
    if (principal === null || initial === null || rate === null || !this.contractDate()) {
      this.formError.set('Preencha valor financiado, data, taxa e saldo devedor.');
      return Promise.resolve();
    }
    if (!this.firstDueDate()) {
      this.formError.set('Informe o vencimento da primeira parcela acompanhada.');
      return Promise.resolve();
    }
    const contract = this.data()?.contract;
    return this.run(async () => {
      this.data.set(
        await firstValueFrom(
          this.api.saveContract(this.accountId(), {
            principalCents: principal,
            contractDate: this.contractDate(),
            annualRateBp: rate,
            termMonths: this.termMonths(),
            initialBalanceCents: initial,
            firstInstallmentNumber: this.firstNumber(),
            firstDueDate: this.firstDueDate(),
            ...(contract && { updatedAt: contract.updatedAt }),
          }),
        ),
      );
      this.panel.set(null);
    });
  }

  protected async findPayment(): Promise<void> {
    this.formError.set(null);
    if (!this.dueDate() || this.installmentTotal() <= 0) {
      this.formError.set('Informe o vencimento e as partes antes de buscar o pagamento.');
      return;
    }
    try {
      const candidates = await firstValueFrom(
        this.api.paymentCandidates(this.accountId(), this.dueDate(), this.installmentTotal()),
      );
      this.candidates.set(candidates);
      if (candidates.length === 0) {
        this.formError.set('Nenhuma despesa com esse valor até 15 dias do vencimento.');
      } else if (!this.transactionId()) {
        this.pickPayment(candidates[0]!.transactionId);
      }
    } catch (error) {
      this.formError.set(errorMessageOf(error));
    }
  }

  protected pickPayment(transactionId: string): void {
    this.transactionId.set(transactionId);
    const candidate = this.candidates().find((item) => item.transactionId === transactionId);
    if (candidate) this.paidOn.set(candidate.transactionDate);
  }

  protected saveInstallment(): Promise<void> {
    if (!this.dueDate() || this.installmentTotal() <= 0) {
      this.formError.set('Informe o vencimento e as partes da parcela.');
      return Promise.resolve();
    }
    const body = {
      number: this.number(),
      dueDate: this.dueDate(),
      totalCents: this.installmentTotal(),
      amortizationCents: this.amortizationCents() ?? 0,
      interestCents: this.interestCents() ?? 0,
      insuranceCents: this.insuranceCents() ?? 0,
      feesCents: this.feesCents() ?? 0,
      paidOn: this.paidOn() || null,
      transactionId: this.paidOn() ? this.transactionId() || null : null,
    };
    const id = this.editingInstallmentId();
    return this.run(async () => {
      this.data.set(
        await firstValueFrom(
          id
            ? this.api.updateInstallment(this.accountId(), id, body)
            : this.api.createInstallment(this.accountId(), body),
        ),
      );
      this.panel.set(null);
    });
  }

  protected async deleteInstallment(installment: FinancingInstallment): Promise<void> {
    if (!(await this.confirm.ask(`Excluir a parcela ${installment.number}?`, 'Excluir')))
      return Promise.resolve();
    return this.run(async () => {
      await firstValueFrom(this.api.deleteInstallment(this.accountId(), installment.id));
      this.data.set(await firstValueFrom(this.api.summary(this.accountId())));
    });
  }

  protected savePrepayment(): Promise<void> {
    const amount = this.prepaymentCents();
    if (amount === null || amount <= 0) {
      this.formError.set('Informe o valor da amortização.');
      return Promise.resolve();
    }
    if (!this.counterpartId()) {
      this.formError.set('Escolha a conta corrente de onde sai o dinheiro.');
      return Promise.resolve();
    }
    return this.run(async () => {
      this.data.set(
        await firstValueFrom(
          this.api.createPrepayment(this.accountId(), {
            prepaidOn: this.prepaidOn(),
            amountCents: amount,
            mode: this.mode(),
            reportedBalanceCents: this.reportedCents(),
            counterpartAccountId: this.counterpartId(),
          }),
        ),
      );
      this.prepaymentCents.set(null);
      this.reportedCents.set(null);
      this.panel.set(null);
    });
  }

  protected async archivePrepayment(prepayment: FinancingPrepayment): Promise<void> {
    if (
      !(await this.confirm.ask(
        'Excluir a amortização extra? A transferência também sai.',
        'Excluir',
      ))
    ) {
      return Promise.resolve();
    }
    return this.run(async () => {
      await firstValueFrom(this.api.archivePrepayment(this.accountId(), prepayment.id));
      this.data.set(await firstValueFrom(this.api.summary(this.accountId())));
    });
  }

  private fillContract(): void {
    const contract = this.data()?.contract;
    this.principalCents.set(contract?.principalCents ?? null);
    this.contractDate.set(contract?.contractDate ?? '');
    this.rate.set(contract ? this.formatRate(contract.annualRateBp) : '');
    this.termMonths.set(contract?.termMonths ?? 360);
    this.initialBalanceCents.set(contract?.initialBalanceCents ?? null);
    this.firstNumber.set(contract?.firstInstallmentNumber ?? 1);
    this.firstDueDate.set(contract?.firstDueDate ?? '');
  }

  /** Parcela nova vem da projeção SAC (só conferir com o boleto). */
  private fillInstallment(installment: FinancingInstallment | null): void {
    const next = this.data()?.projection[0];
    const source = installment ?? next;
    this.editingInstallmentId.set(installment?.id ?? null);
    this.number.set(source?.number ?? 1);
    this.dueDate.set(source?.dueDate ?? '');
    this.amortizationCents.set(source?.amortizationCents ?? null);
    this.interestCents.set(source?.interestCents ?? null);
    this.insuranceCents.set(source?.insuranceCents ?? null);
    this.feesCents.set(source?.feesCents ?? null);
    this.paidOn.set(installment?.paidOn ?? '');
    this.transactionId.set(installment?.transactionId ?? '');
    this.candidates.set([]);
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.formError.set(null);
    try {
      await action();
    } catch (error) {
      this.formError.set(errorMessageOf(error));
    } finally {
      this.busy.set(false);
    }
  }
}
