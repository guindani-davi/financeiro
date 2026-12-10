import { Component, computed, inject, type OnInit, signal } from '@angular/core';
import {
  type Account,
  AccountType,
  addMonthsToDate,
  CardCompetence,
  cardBillDates,
  cardBillMonth,
  cardCompetenceMonth,
} from '@financeiro/shared';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../../../core/http/api-client';
import { errorMessageOf } from '../../../../core/http/api-error';
import { CardCompetenceService } from '../../../../core/preferences/card-competence.service';
import { SessionStore } from '../../../../core/session/session.store';
import { SettingsNav } from '../../../../layout/settings-nav/settings-nav';

const OPTIONS: { mode: CardCompetence; title: string; hint: string }[] = [
  {
    mode: CardCompetence.DUE_MONTH,
    title: 'No mês do vencimento da fatura',
    hint: 'Para quem paga a fatura com o dinheiro que entra no mês em que ela vence',
  },
  {
    mode: CardCompetence.MONTH_BEFORE_DUE,
    title: 'No mês anterior ao vencimento',
    hint: 'Para quem paga a fatura com o dinheiro que entrou no mês das compras',
  },
];

const MONTH = new Intl.DateTimeFormat('pt-BR', { month: 'long', timeZone: 'UTC' });

function dayMonth(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}

function dayBefore(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}

function monthName(isoMonth: string): string {
  return MONTH.format(new Date(`${isoMonth.slice(0, 7)}-01T00:00:00Z`));
}

function today(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

interface CardExample {
  readonly id: string;
  readonly name: string;
  readonly cycle: string;
  readonly purchases: string;
  readonly countsIn: string;
}

/** Configurações › Cartões: em que mês as compras dos cartões do usuário contam (UC-18). */
@Component({
  selector: 'app-card-settings',
  imports: [SettingsNav],
  template: `
    <app-settings-nav />
    <h1 class="text-2xl font-medium">Cartões</h1>
    <p class="text-secondary-ink mt-2 max-w-prose text-sm">
      Em que mês as compras dos seus cartões contam no Início, no Planejamento e nos Relatórios. A
      fatura não muda, só o mês das compras. O cartão do casal conta sempre no mês do vencimento.
    </p>

    @if (error(); as message) {
      <p class="alert alert-error alert-soft mt-4" role="alert">{{ message }}</p>
    }
    @if (saved()) {
      <p class="alert alert-success alert-soft mt-6" role="status">Escolha salva</p>
    }

    <form
      class="card bg-base-100 border border-base-300 mt-6 grid gap-4 p-5 max-w-3xl"
      (submit)="$event.preventDefault(); save()"
    >
      <fieldset class="grid gap-3">
        <legend class="mb-2 font-medium">As compras no cartão contam</legend>
        @for (option of options; track option.mode) {
          <label class="flex items-start gap-3">
            <input
              type="radio"
              name="card-competence"
              class="radio radio-sm mt-0.5"
              [value]="option.mode"
              [checked]="choice() === option.mode"
              (change)="choose(option.mode)"
            />
            <span>
              <span class="block">{{ option.title }}</span>
              <span class="block text-sm text-muted">{{ option.hint }}</span>
            </span>
          </label>
        }
      </fieldset>

      @if (examples().length > 0) {
        <ul class="grid gap-2 border-t border-base-300 pt-4 text-sm" aria-label="Nos seus cartões">
          @for (example of examples(); track example.id) {
            <li>
              <span class="block">{{ example.name }}</span>
              <span class="block text-muted">
                {{ example.cycle }} · compras de {{ example.purchases }} contam em
                <span class="text-base-content">{{ example.countsIn }}</span>
              </span>
            </li>
          }
        </ul>
      }

      <div>
        <button class="btn btn-primary" type="submit" [disabled]="busy() || !changed()">
          Salvar
        </button>
      </div>
    </form>
  `,
})
export class CardSettings implements OnInit {
  private readonly api = inject(ApiClient);
  private readonly competence = inject(CardCompetenceService);
  private readonly session = inject(SessionStore);
  protected readonly options = OPTIONS;
  protected readonly choice = signal<CardCompetence>(CardCompetence.DUE_MONTH);
  protected readonly cards = signal<Account[]>([]);
  protected readonly busy = signal(false);
  protected readonly saved = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly changed = computed(() => this.choice() !== this.competence.mode());

  /** A fatura aberta hoje de cada cartão do usuário, com o mês em que ela conta na escolha. */
  protected readonly examples = computed<CardExample[]>(() => {
    const mode = this.choice();
    const date = today();
    return this.cards().flatMap((card) => {
      if (card.closingDay === null || card.dueDay === null) return [];
      const bill = cardBillMonth(date, card.closingDay, card.dueDay);
      const { closingDate, dueDate } = cardBillDates(bill, card.closingDay, card.dueDay);
      const start = cardBillDates(addMonthsToDate(bill, -1), card.closingDay, card.dueDay);
      return [
        {
          id: card.id,
          name: card.nickname,
          cycle: `fecha dia ${card.closingDay}, vence dia ${card.dueDay}`,
          purchases: `${dayMonth(start.closingDate)} a ${dayMonth(dayBefore(closingDate))} (vencem em ${dayMonth(dueDate)})`,
          countsIn: monthName(cardCompetenceMonth(bill, mode)),
        },
      ];
    });
  });

  public async ngOnInit(): Promise<void> {
    try {
      await this.competence.load();
      this.choice.set(this.competence.mode());
      const userId = this.session.currentUser()?.id;
      const accounts = await firstValueFrom(this.api.get<Account[]>('/accounts'));
      this.cards.set(
        accounts.filter(
          (account) =>
            account.type === AccountType.CREDIT_CARD &&
            account.ownerId === userId &&
            account.archivedAt === null,
        ),
      );
    } catch (error) {
      this.error.set(errorMessageOf(error));
    }
  }

  protected choose(mode: CardCompetence): void {
    this.saved.set(false);
    this.choice.set(mode);
  }

  protected async save(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.competence.save(this.choice());
      this.saved.set(true);
    } catch (error) {
      this.error.set(errorMessageOf(error));
    } finally {
      this.busy.set(false);
    }
  }
}
