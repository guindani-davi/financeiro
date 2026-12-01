import { Component, computed, input } from '@angular/core';
import { Money } from '@financeiro/shared';

/**
 * Valor como num livro-caixa: mono tabular, com os centavos mais apagados (a assinatura do app).
 * Para os números principais; nas linhas comuns basta o pipe `money`.
 */
@Component({
  selector: 'app-money',
  host: { class: 'money whitespace-nowrap' },
  template: `{{ whole() }}<span class="cents">{{ centsText() }}</span>`,
})
export class MoneyValue {
  public readonly cents = input.required<number>({ alias: 'value' });

  private readonly parts = computed(() => {
    const text = Money.fromCents(this.cents()).format();
    const comma = text.lastIndexOf(',');
    return comma < 0 ? [text, ''] : [text.slice(0, comma), text.slice(comma)];
  });

  protected readonly whole = computed(() => this.parts()[0]);
  protected readonly centsText = computed(() => this.parts()[1]);
}
