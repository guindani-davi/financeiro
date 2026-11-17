import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { Money, ReferenceMonth } from '@financeiro/shared';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
})
export class App {
  // Provisório (fase 0): confirma que o pacote shared funciona no front.
  protected readonly currentMonth = ReferenceMonth.fromInstant(new Date()).format();
  protected readonly sample = Money.fromCents(123456).format();
}
