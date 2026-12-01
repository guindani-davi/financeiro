import { computed, DestroyRef, effect, inject, Service, signal } from '@angular/core';
import {
  type Appearance,
  DEFAULT_APPEARANCE,
  findDaisyTheme,
  resolveTheme,
  ThemeMode,
} from '@financeiro/shared';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../http/api-client';

/** Chave do aparelho; o script de `index.html` lê a mesma para abrir sem piscar. */
export const APPEARANCE_STORAGE_KEY = 'financeiro.appearance';

/**
 * Tema em uso (Configurações › Aparência). A escolha vale por usuário, no servidor; a cópia no
 * aparelho só serve para abrir já no tema certo.
 */
@Service()
export class ThemeService {
  private readonly api = inject(ApiClient);
  private readonly media = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
  private readonly systemDark = signal(this.media?.matches ?? false);

  public readonly appearance = signal<Appearance>(readStored() ?? DEFAULT_APPEARANCE);
  public readonly activeTheme = computed(() =>
    resolveTheme(this.appearance(), this.systemDark() ? 'dark' : 'light'),
  );

  public constructor() {
    const listener = (event: MediaQueryListEvent): void => this.systemDark.set(event.matches);
    this.media?.addEventListener('change', listener);
    inject(DestroyRef).onDestroy(() => this.media?.removeEventListener('change', listener));

    effect(() => {
      const theme = this.activeTheme();
      document.documentElement.dataset['theme'] = theme;
      updateThemeColor();
    });
    effect(() => store(this.appearance()));
  }

  /** Traz a escolha da conta (ao entrar no app). Sem rede, fica a do aparelho. */
  public async load(): Promise<void> {
    try {
      this.appearance.set(
        normalize(await firstValueFrom(this.api.get<Appearance>('/users/me/appearance'))),
      );
    } catch {
      // A aparência não impede o uso do app.
    }
  }

  /** Aplica na hora e salva; se o servidor recusar, volta ao que era e repassa o erro. */
  public async save(next: Appearance): Promise<void> {
    const previous = this.appearance();
    this.appearance.set(next);
    try {
      this.appearance.set(
        normalize(await firstValueFrom(this.api.put<Appearance>('/users/me/appearance', next))),
      );
    } catch (error) {
      this.appearance.set(previous);
      throw error;
    }
  }
}

function normalize(appearance: Appearance): Appearance {
  const known = (name: string, fallback: string) => (findDaisyTheme(name) ? name : fallback);
  return {
    mode: appearance.mode === ThemeMode.FIXED ? ThemeMode.FIXED : ThemeMode.AUTO,
    lightTheme: known(appearance.lightTheme, DEFAULT_APPEARANCE.lightTheme),
    darkTheme: known(appearance.darkTheme, DEFAULT_APPEARANCE.darkTheme),
    fixedTheme: known(appearance.fixedTheme, DEFAULT_APPEARANCE.fixedTheme),
  };
}

function readStored(): Appearance | null {
  try {
    const raw = localStorage.getItem(APPEARANCE_STORAGE_KEY);
    return raw ? normalize(JSON.parse(raw) as Appearance) : null;
  } catch {
    return null;
  }
}

function store(appearance: Appearance): void {
  try {
    localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(appearance));
  } catch {
    // Navegador sem armazenamento: o tema vem do servidor a cada entrada.
  }
}

/** A barra do navegador e do app instalado acompanham o fundo do tema. */
function updateThemeColor(): void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  const background = getComputedStyle(document.documentElement)
    .getPropertyValue('--color-base-100')
    .trim();
  const hex = background ? toHex(background) : null;
  if (meta && hex) meta.content = hex;
}

/** Converte qualquer cor CSS (os temas usam oklch) em #rrggbb pelo canvas. */
function toHex(color: string): string | null {
  try {
    const context = document.createElement('canvas').getContext('2d');
    if (!context) return null;
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    const [red, green, blue] = context.getImageData(0, 0, 1, 1).data;
    return `#${[red, green, blue].map((part) => (part ?? 0).toString(16).padStart(2, '0')).join('')}`;
  } catch {
    return null;
  }
}
