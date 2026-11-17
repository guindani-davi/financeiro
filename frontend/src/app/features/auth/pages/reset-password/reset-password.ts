import { DOCUMENT } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import {
  form,
  FormField,
  FormRoot,
  maxLength,
  minLength,
  required,
  validate,
} from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@financeiro/shared';
import { errorMessageOf } from '../../../../core/http/api-error';
import { AuthFacade } from '../../../../core/session/auth.facade';
import { FieldError } from '../../../../ui/field-error/field-error';
import { AuthLayout } from '../../components/auth-layout/auth-layout';

interface ResetFormModel {
  newPassword: string;
  confirmation: string;
}

/** Lê o token do fragmento (#token=...) e o tira da barra de endereço. */
function takeTokenFromFragment(document: Document): string | null {
  const params = new URLSearchParams(document.location.hash.replace(/^#/, ''));
  const token = params.get('token');
  if (token) {
    document.defaultView?.history.replaceState(null, '', document.location.pathname);
  }
  return token;
}

@Component({
  selector: 'app-reset-password',
  imports: [FormField, FormRoot, RouterLink, FieldError, AuthLayout],
  templateUrl: './reset-password.html',
})
export class ResetPassword {
  private readonly auth = inject(AuthFacade);
  private readonly token = takeTokenFromFragment(inject(DOCUMENT));

  protected readonly hasToken = this.token !== null;
  protected readonly done = signal(false);
  protected readonly serverError = signal<string | null>(null);
  protected readonly minLength = PASSWORD_MIN_LENGTH;
  protected readonly model = signal<ResetFormModel>({ newPassword: '', confirmation: '' });
  protected readonly resetForm = form(
    this.model,
    (path) => {
      required(path.newPassword, { message: 'Informe a nova senha.' });
      minLength(path.newPassword, PASSWORD_MIN_LENGTH, {
        message: `Use pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`,
      });
      maxLength(path.newPassword, PASSWORD_MAX_LENGTH, {
        message: `Use no máximo ${PASSWORD_MAX_LENGTH} caracteres.`,
      });
      validate(path.confirmation, ({ value, valueOf }) =>
        value() === valueOf(path.newPassword)
          ? undefined
          : { kind: 'mismatch', message: 'As senhas não conferem.' },
      );
    },
    {
      submission: {
        action: async () => {
          this.serverError.set(null);
          try {
            await this.auth.completePasswordReset({
              token: this.token ?? '',
              newPassword: this.model().newPassword,
            });
            this.done.set(true);
          } catch (error) {
            this.serverError.set(errorMessageOf(error));
          }
          return undefined;
        },
      },
    },
  );
}
