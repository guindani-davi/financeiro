import { Component, inject, signal } from '@angular/core';
import { email, form, FormField, FormRoot, required } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { errorMessageOf } from '../../../../core/http/api-error';
import { AuthFacade } from '../../../../core/session/auth.facade';
import { FieldError } from '../../../../ui/field-error/field-error';
import { AuthLayout } from '../../components/auth-layout/auth-layout';

@Component({
  selector: 'app-forgot-password',
  imports: [FormField, FormRoot, RouterLink, FieldError, AuthLayout],
  template: `
    <app-auth-layout title="Redefinir a senha">
      @if (sent()) {
        <p class="text-sm text-secondary-ink" role="status">
          Se o e-mail estiver cadastrado, você vai receber um link para criar uma nova senha. O link
          vale por 1 hora.
        </p>
      } @else {
        <form [formRoot]="requestForm" class="space-y-4" novalidate>
          <div>
            <label class="field-label" for="email">E-mail</label>
            <input
              id="email"
              class="input w-full"
              type="email"
              autocomplete="username"
              inputmode="email"
              [formField]="requestForm.email"
            />
            <app-field-error [field]="requestForm.email" />
          </div>
          @if (serverError(); as message) {
            <p class="text-sm text-error" role="alert">{{ message }}</p>
          }
          <button
            class="btn btn-primary w-full"
            type="submit"
            [disabled]="requestForm().submitting()"
          >
            Enviar link
          </button>
        </form>
      }
      <p class="mt-4 text-center text-sm">
        <a class="link link-hover link-primary" routerLink="/login">Voltar ao login</a>
      </p>
    </app-auth-layout>
  `,
})
export class ForgotPassword {
  private readonly auth = inject(AuthFacade);

  protected readonly sent = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly model = signal({ email: '' });
  protected readonly requestForm = form(
    this.model,
    (path) => {
      required(path.email, { message: 'Informe o e-mail.' });
      email(path.email, { message: 'E-mail inválido.' });
    },
    {
      submission: {
        action: async () => {
          this.serverError.set(null);
          try {
            await this.auth.startPasswordReset(this.model());
            this.sent.set(true);
          } catch (error) {
            this.serverError.set(errorMessageOf(error));
          }
          return undefined;
        },
      },
    },
  );
}
