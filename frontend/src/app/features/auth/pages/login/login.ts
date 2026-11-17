import { Component, inject, signal } from '@angular/core';
import { email, form, FormField, FormRoot, required } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { errorMessageOf } from '../../../../core/http/api-error';
import { AuthFacade } from '../../../../core/session/auth.facade';
import { FieldError } from '../../../../ui/field-error/field-error';
import { AuthLayout } from '../../components/auth-layout/auth-layout';

interface LoginFormModel {
  email: string;
  password: string;
}

@Component({
  selector: 'app-login',
  imports: [FormField, FormRoot, RouterLink, FieldError, AuthLayout],
  templateUrl: './login.html',
})
export class Login {
  private readonly auth = inject(AuthFacade);
  private readonly router = inject(Router);

  protected readonly serverError = signal<string | null>(null);
  protected readonly model = signal<LoginFormModel>({ email: '', password: '' });
  protected readonly loginForm = form(
    this.model,
    (path) => {
      required(path.email, { message: 'Informe o e-mail.' });
      email(path.email, { message: 'E-mail inválido.' });
      required(path.password, { message: 'Informe a senha.' });
    },
    {
      submission: {
        action: async () => {
          this.serverError.set(null);
          try {
            await this.auth.login(this.model());
            await this.router.navigateByUrl('/');
          } catch (error) {
            this.serverError.set(errorMessageOf(error));
          }
          return undefined;
        },
      },
    },
  );
}
