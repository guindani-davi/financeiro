import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { IAuthApi } from '../../../../core/session/i.auth.api';
import { SessionStore } from '../../../../core/session/session.store';
import { FakeAuthApi, TEST_PASSWORD } from '../../../../testing/fake-auth.api';
import { Login } from './login';

function fillAndSubmit(fixture: ComponentFixture<Login>, email: string, password: string): void {
  const element = fixture.nativeElement as HTMLElement;
  for (const [selector, value] of [
    ['#email', email],
    ['#password', password],
  ] as const) {
    const input = element.querySelector<HTMLInputElement>(selector);
    if (!input) throw new Error(`campo ${selector} não encontrado`);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
  }
  element.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
}

describe('Login', () => {
  let fixture: ComponentFixture<Login>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Login],
      providers: [provideRouter([]), { provide: IAuthApi, useValue: new FakeAuthApi() }],
    }).compileComponents();
    fixture = TestBed.createComponent(Login);
    await fixture.whenStable();
  });

  it('não chama a API com campos vazios e mostra o que falta', async () => {
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button')?.click();
    await fixture.whenStable();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Informe o e-mail.');
    expect(text).toContain('Informe a senha.');
  });

  it('mostra a mensagem da API quando a senha está errada', async () => {
    fillAndSubmit(fixture, 'davi@example.com', 'senha-errada-qualquer');
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'E-mail ou senha incorretos.',
    );
    expect(TestBed.inject(SessionStore).isAuthenticated()).toBe(false);
  });

  it('inicia a sessão e vai para o início com a senha certa', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fillAndSubmit(fixture, 'davi@example.com', TEST_PASSWORD);
    await fixture.whenStable();
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/'));
    expect(TestBed.inject(SessionStore).currentUser()?.name).toBe('Davi');
  });
});
