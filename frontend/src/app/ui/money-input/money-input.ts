import { Component, effect, input, model, output, signal } from '@angular/core';
import type { FormValueControl } from '@angular/forms/signals';
import { Money } from '@financeiro/shared';

/**
 * Campo de valor em reais ("1.234,56"), ligado a um campo de formulário em centavos.
 * Texto que não é valor válido deixa o campo em `null` (o schema decide se é erro).
 */
@Component({
  selector: 'app-money-input',
  template: `
    <div class="relative">
      <span class="pointer-events-none absolute inset-y-0 left-3 flex items-center text-slate-500"
        >R$</span
      >
      <input
        class="field-input pl-10 text-right tabular-nums"
        type="text"
        inputmode="decimal"
        autocomplete="off"
        [id]="inputId()"
        [attr.aria-label]="ariaLabel()"
        [value]="text()"
        [disabled]="disabled()"
        [attr.aria-invalid]="invalid() && touched() ? 'true' : null"
        (input)="read($any($event.target).value)"
        (blur)="normalize()"
      />
    </div>
  `,
})
export class MoneyInput implements FormValueControl<number | null> {
  public readonly value = model<number | null>(null);
  public readonly disabled = input(false);
  public readonly invalid = input(false);
  public readonly touched = input(false);
  public readonly touch = output<void>();
  public readonly inputId = input<string | null>(null);
  /** Para campos sem `<label>` visível (ex.: valor de cada item). */
  public readonly ariaLabel = input<string | null>(null);

  protected readonly text = signal('');

  public constructor() {
    // Valor vindo do formulário (ex.: edição) → texto formatado, sem atrapalhar a digitação.
    effect(() => {
      const cents = this.value();
      const typed = Money.parse(this.text())?.toCents() ?? null;
      if (cents !== typed) {
        this.text.set(cents === null ? '' : Money.fromCents(cents).formatPlain());
      }
    });
  }

  protected read(text: string): void {
    this.text.set(text);
    this.value.set(Money.parse(text)?.toCents() ?? null);
  }

  protected normalize(): void {
    const cents = this.value();
    if (cents !== null) {
      this.text.set(Money.fromCents(cents).formatPlain());
    }
    this.touch.emit();
  }
}
