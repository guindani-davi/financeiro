# 03 — Front-end

> Vigente · 2026-11-16 · atualizado em 2026-12-01 · Base: [especificação](../especificacao.md) (telas na seção 11, requisitos não funcionais na seção 10) e [02 — Back-end](02-backend.md).
> Diagramas: [classes do front-end](diagramas/classes-frontend.md) · [renovação de sessão no front](diagramas/sequencia/front-renovar-sessao.md).
> Fontes consultadas em nov/2026: [style guide do Angular](https://angular.dev/style-guide), [novidades do Angular 22.0 (Ninja Squad)](https://blog.ninja-squad.com/2026/06/03/what-is-new-angular-22.0), [lançamento do v22 (InfoQ)](https://www.infoq.com/news/2026/08/angular-v22-released/).

## 1. Versão e o que mudou no Angular

**Angular 22** (lançado em 3/6/2026; a versão atual é a 22.x). O Angular passou a ter **uma versão maior por ano**, e o v23 está previsto para jun/2027. O `base-saas` está no 21, com o CLI 22 desalinhado; aqui CLI e framework ficam na mesma versão.

O que o v22 traz e que este projeto adota:

| Recurso | Situação no v22 | Uso aqui |
|---|---|---|
| **Zoneless** | padrão desde o v21 | Sem `zone.js`. A detecção de mudanças é guiada por signals |
| **OnPush** | **padrão** (o antigo `Default` virou `Eager`) | Todos os componentes. `Eager` é proibido |
| **Signal Forms** (`form()`, `[formField]`) | estável | Todos os formulários |
| **Resources** (`resource`, `rxResource`, `httpResource`) | estáveis | Leitura de dados nos stores |
| **`@Service()`** | novo; equivale a `@Injectable({ providedIn: 'root' })` | Serviços concretos e globais |
| **`HttpClient` com Fetch** | padrão | Nada a configurar |
| **`strictTemplates`** | padrão | Ligado |
| **Vitest** | test runner principal | Testes unitários (já previsto no Husky e no CI) |
| **Angular Aria** (`@angular/aria`) | estável (GA) | Instalado, ainda sem uso: os componentes de hoje são os do DaisyUI sobre elementos HTML nativos |
| `@boundary` (error boundary no template) | ainda não está no 22.0 | Avaliar quando sair |
| `debounced()` | experimental | **Não usar** (regra: nada experimental) |

Requisitos: **TypeScript 6** (o v22 não aceita o 5.9) e Node 22 ou superior. O `.nvmrc` com Node 24 atende.

## 2. Princípios

1. **Orientação a objetos como no back-end.** Contratos como classes abstratas usadas como token de injeção, com a implementação separada. Os componentes dependem do contrato, nunca do `HttpClient`.
2. **Signals para estado, RxJS só nas bordas.** Estado é signal; RxJS aparece só no HTTP e em fluxos de eventos (ex.: busca com *debounce*).
3. **O front não decide regra de negócio.** Privacidade da mesada, cálculos de saldo, rateio e orçamento vêm prontos da API. O front valida formulários para dar feedback rápido, mas quem decide é o back-end.
4. **Mobile-first.** Toda tela é desenhada primeiro para o celular. O lançamento de um gasto precisa caber em poucos toques.
5. **Nada experimental** em produção.

## 3. Estrutura de pastas

O style guide do Angular recomenda organizar **por funcionalidade** (*feature*), não por tipo de arquivo. Dentro de cada feature, as subpastas separam as camadas, como os módulos do back-end.

```
frontend/src/
├─ main.ts
├─ index.html                   # manifest (PWA) e script que aplica o tema antes do app subir
├─ styles.css                   # Tailwind + DaisyUI (todos os temas) e a classe `money`
└─ app/
   ├─ app.ts                    # componente raiz (<router-outlet /> e o modal de confirmação)
   ├─ app.config.ts             # providers globais
   ├─ app.routes.ts             # rotas de primeiro nível (lazy)
   ├─ core/                     # infraestrutura global (uma instância)
   │  ├─ http/
   │  │  ├─ api-client.ts       # wrapper do HttpClient: prefixo /api e envelope { data }
   │  │  ├─ api-error.ts        # erro tipado a partir do ApiErrorResponse
   │  │  ├─ client-header.interceptor.ts
   │  │  └─ error.interceptor.ts
   │  ├─ session/
   │  │  ├─ session.store.ts    # usuário logado e access token
   │  │  ├─ auth.facade.ts      # login, logout e redefinição de senha
   │  │  ├─ token-refresher.ts  # renovação única e compartilhada
   │  │  ├─ auth.interceptor.ts
   │  │  ├─ auth.guards.ts      # authGuard e guestGuard
   │  │  ├─ i.auth.api.ts
   │  │  └─ implementations/auth.http-api.ts
   │  ├─ appearance/theme.service.ts  # tema em uso (data-theme), salvo na conta e no aparelho
   │  ├─ files/prepare-upload.ts  # reduz fotos antes do envio
   │  └─ formatting/money.pipe.ts
   ├─ ui/                       # componentes visuais reutilizáveis, sem regra de negócio
   │  ├─ money/                 # <app-money>: valor em mono com centavos apagados
   │  ├─ money-input/
   │  ├─ month-switcher/        # o mês da página com as setas
   │  ├─ section-tabs/          # abas de Planejamento, Patrimônio e Configurações
   │  ├─ confirm-dialog/        # ConfirmService + modal (no lugar do window.confirm)
   │  ├─ split-editor/          # partes do rateio (UC-41)
   │  └─ field-error/
   ├─ layout/                   # casca (shell) e os submenus de Planejamento, Patrimônio e Configurações
   ├─ testing/                  # fakes das APIs para os testes
   └─ features/
      ├─ appearance/            # Configurações › Aparência (UC-65)
      ├─ auth/                  # login, redefinição de senha
      ├─ dashboard/
      ├─ transactions/
      ├─ accounts/
      │  ├─ accounts.routes.ts
      │  ├─ data/
      │  │  ├─ i.accounts.api.ts
      │  │  ├─ implementations/accounts.http-api.ts
      │  │  └─ accounts.mapper.ts
      │  ├─ state/accounts.store.ts
      │  ├─ forms/account.form.ts
      │  └─ pages/
      │     ├─ account-list/      # account-list.ts / .html (+ .spec.ts)
      │     ├─ account-form/
      │     ├─ card-summary/
      │     └─ institution-list/
      └─ ...                    # categories, people, planning, notifications, investments, reserves, financing, reports, history
```

Regras:
- Uma feature **não importa outra feature**. O que for comum vai para `core/`, `ui/` ou `@financeiro/shared`.
- `ui/` não injeta stores nem APIs: recebe tudo por `input()` e avisa por `output()`.
- Testes ficam ao lado do arquivo (`account-list.spec.ts`), como pede o style guide.

## 4. Nomes de arquivos e classes

O Angular 20+ deixou opcional o sufixo de tipo (`user-profile.ts` em vez de `user-profile.component.ts`). Para combinar com o back-end:

| Tipo | Arquivo | Classe |
|---|---|---|
| Componente (página ou visual) | `account-list.ts` + `.html` (+ `.css` se precisar) | `AccountList` |
| Contrato | `i.accounts.api.ts` | `IAccountsApi` (abstrata) |
| Implementação HTTP | `implementations/accounts.http-api.ts` | `AccountsHttpApi` |
| Store | `accounts.store.ts` | `AccountsStore` |
| Mapper | `account.mapper.ts` | `AccountMapper` |
| Formulário | `account.form.ts` | `createAccountForm()` + `AccountFormModel` |
| Pipe | `money.pipe.ts` | `MoneyPipe` |
| Guard / interceptor | `auth.guards.ts`, `auth.interceptor.ts` | `authGuard`, `authInterceptor` (funções) |

- Componentes seguem o padrão novo do Angular (sem sufixo). As demais classes mantêm o papel no nome do arquivo, como no back-end.
- Seletor dos componentes com o prefixo `app-` (`<app-account-card>`).
- URLs do app em inglês (`/accounts/:id`), como as rotas da API. Os textos da interface são em português.

## 5. Camadas de uma feature

```mermaid
flowchart LR
    P[Página<br/>pages/] --> S[Store<br/>state/]
    P --> C[Componentes<br/>components/ e ui/]
    S --> I[IAccountsApi<br/>contrato]
    H[AccountsHttpApi] -. implementa .-> I
    H --> A[ApiClient<br/>core/http]
    H --> M[AccountMapper]
    M --> D[Account<br/>@financeiro/shared]
```

### 5.1 API (`data/`)
- Contrato: classe abstrata `IAccountsApi`, com métodos que devolvem `Observable` de **modelos** (nunca JSON cru).
- Implementação: `AccountsHttpApi extends IAccountsApi`. Usa o `ApiClient` (que já cuida do prefixo `/api`, do envelope `{ data, timestamp }` e dos erros) e o mapper.
- Registro nas rotas da feature, com o mesmo padrão do back-end:

  ```ts
  // accounts.routes.ts
  export const ACCOUNTS_ROUTES: Routes = [
    {
      path: '',
      providers: [
        { provide: IAccountsApi, useClass: AccountsHttpApi },
        AccountsStore,
      ],
      children: [
        { path: '', component: AccountList, title: 'Contas' },
        { path: ':accountId', component: AccountDetail, title: 'Conta' },
      ],
    },
  ];
  ```

  Os providers ficam na rota (e não em `root`), porque só existem enquanto a feature está carregada. Contratos usados por várias features (ex.: `IAuthApi`) são registrados no `app.config.ts`.

### 5.2 Mapper
- O JSON da API não tem métodos. O mapper converte a resposta (formato de transporte) no **modelo de domínio do `@financeiro/shared`**, com os value objects:
  - centavos → `Money`;
  - `"2026-11-01"` → `ReferenceMonth`;
  - datas ISO → `Date`.
- O caminho inverso (modelo do formulário → DTO de entrada) também fica no mapper.
- É o ganho direto da orientação a objetos: **o mesmo `Money` e o mesmo `ReferenceMonth`** no back e no front, com os mesmos testes.

### 5.3 Store (`state/`)
Classe com estado em signals, uma por feature (sem NgRx: o app é pequeno e os stores simples bastam).

```ts
@Injectable()
export class AccountsStore {
  private readonly api = inject(IAccountsApi);

  private readonly includeArchived = signal(false);

  private readonly accountsResource = rxResource({
    params: () => ({ includeArchived: this.includeArchived() }),
    stream: ({ params }) => this.api.list(params),
  });

  readonly accounts = computed(() => this.accountsResource.value() ?? []);
  readonly isLoading = this.accountsResource.isLoading;
  readonly error = this.accountsResource.error;
  readonly totalBalance = computed(() =>
    this.accounts().reduce((sum, a) => sum.add(a.currentBalance), Money.zero()),
  );

  showArchived(value: boolean): void {
    this.includeArchived.set(value);
  }

  async archive(id: Account['id']): Promise<void> {
    await firstValueFrom(this.api.archive(id));
    this.accountsResource.reload();
  }
}
```

- Estado gravável é **privado**. Para fora saem só signals somente leitura e `computed`.
- **O store vive a sessão inteira.** Ele fica nos `providers` da rota da feature, e o injetor de uma rota só morre quando a página é recarregada. O `rxResource` não busca de novo sozinho. Por isso todo store tem `refresh()`, que chama `reload()` em todos os seus resources. A rota usa o guard `refreshOnEnter(Store)` (`core/state/refresh-on-enter.ts`), que roda a cada entrada na tela. Assim, o que outra tela gravou (uma conta nova, um lançamento) aparece sem recarregar. Na rota pai, o guard leva `runGuardsAndResolvers: 'always'` para valer também entre as telas filhas. Enquanto busca, o valor antigo continua na tela.
- Leituras: `rxResource` (recarrega sozinho quando os parâmetros mudam).
- Escritas: métodos `async` que chamam a API e depois `reload()`. Sem atualização otimista por enquanto (a fonte da verdade é o back-end, e são só dois usuários).
- **Dados do outro usuário:** não há tempo real. Os stores recarregam ao voltar para a aba (`visibilitychange`) e ao navegar para a tela.

### 5.4 Páginas e componentes
- **Página** (`pages/`): injeta o store, lê parâmetros de rota como `input()` (`withComponentInputBinding`) e repassa dados para componentes.
- **Componente de apresentação** (`components/`, `ui/`): só `input()`/`output()`/`model()`, sem injeção de store ou API.
- Regras do style guide:
  - `inject()` em vez de construtor;
  - membros usados só no template são `protected`;
  - `input`, `output`, `model` e queries são `readonly`;
  - `[class.x]` e `[style.x]` em vez de `ngClass`/`ngStyle`;
  - métodos com nome da ação (`archiveAccount()`), não do evento (`onClick()`);
  - lógica de template complexa vira `computed`;
  - controle de fluxo nativo (`@if`, `@for`, `@switch`, `@defer`).

### 5.5 Formulários (Signal Forms)
- Um arquivo por formulário em `forms/`, com o modelo e o *schema* de validação:

  ```ts
  export interface AccountFormModel {
    nickname: string;
    type: AccountType | null;
    institutionId: string | null;
    openingBalance: Money;
    openingBalanceDate: Date | null;
  }

  export function createAccountForm(model: WritableSignal<AccountFormModel>) {
    return form(model, (path) => {
      required(path.nickname, { message: 'Informe um apelido.' });
      maxLength(path.nickname, 60, { message: 'Use no máximo 60 caracteres.' });
      required(path.type, { message: 'Escolha o tipo.' });
      required(path.institutionId, { message: 'Escolha a instituição.' });
      required(path.openingBalanceDate, { message: 'Informe a data do saldo.' });
    });
  }
  ```

- No template, `[formField]="accountForm.nickname"`.
- As regras espelham os DTOs do back-end (mesmos limites), mas o back-end continua sendo a autoridade. Erros `400` da API com `details` são exibidos no campo correspondente.
- Campos de dinheiro usam o componente `ui/money-input` (teclado numérico, digitação em centavos, valor `Money`).

## 6. HTTP e sessão

### 6.1 Mesma origem
Com o Vercel Services, front e API ficam no mesmo domínio (`/api/*` vai para o Nest). Por isso:
- o front chama caminhos relativos (`/api/accounts`), sem URL em arquivo de ambiente;
- **não há CORS** em produção;
- em desenvolvimento, o `ng serve` usa `proxy.conf.json` para mandar `/api` ao Nest local (`localhost:3000`).

### 6.2 Interceptores (funções, como o Angular recomenda)

| Interceptor | Faz |
|---|---|
| `authInterceptor` | Adiciona `Authorization: Bearer <access token>` nas chamadas para `/api` (exceto as rotas públicas de auth). Num `401`, pede ao `TokenRefresher` uma renovação e repete a chamada **uma vez** |
| `errorInterceptor` | Converte o corpo de erro da API em `ApiError` (código, mensagem em pt-BR, detalhes). A tela que fez a chamada mostra a mensagem |
| `clientHeaderInterceptor` | Adiciona `X-Requested-With: XMLHttpRequest` nas chamadas para `/api` (proteção CSRF nas rotas de auth) |

O `TokenRefresher` é uma classe: se várias chamadas recebem `401` ao mesmo tempo, **só uma renovação acontece**, e as outras esperam por ela. Entre **abas**, a renovação usa a Web Locks API (`navigator.locks.request('session-refresh', ...)`): sem isso, duas abas renovando juntas apresentariam o mesmo refresh token, e o back-end trataria o segundo uso como roubo e derrubaria todas as sessões. Fluxo completo no [diagrama de sequência](diagramas/sequencia/front-renovar-sessao.md).

### 6.3 Onde ficam os tokens (decidido em 2026-11-16)

| Token | Onde |
|---|---|
| Access token (curto) | **Só na memória** (`SessionStore`). Some ao recarregar a página e é obtido de novo pela renovação |
| Refresh token | **Cookie `HttpOnly`**, `Secure`, `SameSite=Strict`, `Path=/api/auth`. O JavaScript do front nunca o vê |

Com o cookie `HttpOnly`, um script malicioso injetado na página (XSS) não consegue ler o refresh token. Com front e API no mesmo domínio, o cookie funciona sem CORS. `SameSite=Strict` mais a checagem de um cabeçalho próprio (`X-Requested-With`) nas rotas de auth cobrem o CSRF.

O `login` devolve o cookie com `Set-Cookie`, e as rotas `refresh` e `logout` o leem de lá (detalhes em [02 — Back-end, seção 8](02-backend.md#8-autenticação-e-contexto-da-requisição)). As chamadas para `refresh` e `logout` levam o cabeçalho `X-Requested-With: XMLHttpRequest`. A alternativa descartada era o `localStorage` (como no `base-saas`), exposto a XSS.

As telas de entrada usam o `AuthFacade` (`core/session/`), que chama o `IAuthApi` e atualiza o `SessionStore`. O `SessionStore` só guarda estado; quem fala com a API é o facade ou o `TokenRefresher`.

### 6.4 Início do app
- `provideAppInitializer` tenta renovar a sessão (o cookie vai sozinho). Se der certo, o usuário entra direto. Se não, vai para o login.
- `authGuard` (`CanMatchFn`) protege todas as rotas, exceto `login` e `reset-password`.

## 7. Interface

| Tema | Decisão |
|---|---|
| CSS | **Tailwind CSS 4** com **DaisyUI 5** (`@plugin 'daisyui' { themes: all; }`). As cores vêm só do tema: papéis `base-100/200/300`, `base-content`, `primary`, `error`, `warning`, `success`. Não há paleta própria nem classes `dark:` |
| Temas | Os 35 temas do DaisyUI, escolhidos por usuário em Configurações › Aparência (UC-65): **Automático** (um tema claro e um escuro, seguindo o sistema) ou **Fixo**. A lista vem do pacote (`npm run themes:generate` → `packages/shared/src/appearance/daisy-themes.ts`); um teste falha se ela ficar desatualizada. O `ThemeService` aplica `data-theme` no `<html>` e atualiza o `theme-color`; um script em `index.html` aplica o tema guardado no aparelho antes do Angular subir, para não piscar |
| Componentes | Os do DaisyUI (`btn`, `input`, `select`, `card`, `alert`, `badge`, `tabs`, `join`, `menu`, `dock`, `drawer`, `modal`, `table`, `skeleton`) e os próprios em `ui/`. Confirmações pelo `ConfirmService` (modal do tema), nunca `window.confirm`. **Angular Aria** e o **CDK** estão instalados para quando surgir um componente que precise deles (combobox, overlay), mas nada os importa hoje. Sem Angular Material |
| Ícones | **lucide** (`@lucide/angular`), 18 px e traço 1,5 (`provideLucideConfig`), na cor do texto. Nada de setas ou símbolos em texto no lugar de ícone |
| Tipografia | **IBM Plex Sans** na interface e **IBM Plex Mono** nos valores (`@fontsource`). Pesos 400 e 500; hierarquia por tamanho e cor. Títulos de página em 24 px |
| Assinatura | Os valores principais (resumos, totais, saldos) usam `<app-money>`: mono tabular, com os centavos mais apagados, como num livro-caixa. Nas linhas comuns, a classe `money` com o pipe |
| Layout | Desktop: barra lateral fixa (`drawer lg:drawer-open`) com os 7 destinos, avisos e sair no rodapé; conteúdo fluido até 1440 px. Celular: barra inferior (`dock`) com Início, Lançamentos, Planejamento, Contas e **Mais**, que abre a lateral. Subpáginas de uma seção em abas no topo da página |
| Ações rápidas | Lançamento rápido numa tela própria, com atalho no menu (celular e desktop) |
| Gráficos | Sem biblioteca de gráficos (decidido na fase 6): as barras dos relatórios são feitas em CSS |
| Instalação no celular | Web app manifest (`public/manifest.webmanifest`: ícone na tela inicial, abre em tela cheia), entregue na fase 6. **Sem service worker com cache de dados**: dados financeiros não ficam guardados no aparelho. Guia: [instalar no celular](../guias/instalar-no-celular.md) |

### 7.1 Formatação
- `LOCALE_ID` = `pt-BR` e fuso `America/Sao_Paulo` em todos os pipes de data.
- Dinheiro sempre por `Money.format()` (pipe `money` ou `<app-money>`): `R$ 1.234,56`, em mono. Saldos negativos na cor de erro do tema, com sinal; nas listas de lançamentos o sinal basta.
- Textos de uma frase sem ponto final: rótulos, botões, estados vazios, dicas, avisos, erros de validação e as mensagens de erro da API. Só texto de duas frases ou mais mantém os pontos.
- Seletores longos agrupados com `<optgroup>`: contas pelo dono (cada usuário, depois o casal; `ui/account-groups`) e subcategorias pela categoria (`ui/category-groups`).
- Mês de competência por `ReferenceMonth` (pipe `referenceMonth`): "novembro de 2026".
- Um idioma só: os textos ficam direto nos templates, sem o sistema de i18n do Angular.

### 7.2 Privacidade da mesada na tela
O front só exibe o que a API devolve. Para o outro usuário, a API manda apenas o total mensal da mesada. A tela mostra uma linha "Mesada de {nome} — R$ X" sem detalhe e sem link. Nenhuma regra de privacidade é implementada no front.

## 8. Segurança

- Nenhuma chave ou segredo no front (nem do Supabase): ele só fala com a API.
- **Proibido** `innerHTML` com dado vindo da API e `bypassSecurityTrust*`. O Angular já escapa tudo nos templates.
- CSP restritiva e cabeçalhos de segurança configurados no `vercel.json`, para as respostas do front (o Helmet cobre a API).
- Anexos abertos por URL assinada de curta duração, pedida à API no momento do clique.
- Ao sair (ou quando a renovação falha), o `SessionStore` e todos os stores são limpos.

## 9. Testes

| Tipo | O que testa | Como |
|---|---|---|
| Unitário puro | mappers, value objects, funções de formulário | Vitest, sem TestBed |
| Store | estados, `computed`, chamadas à API | TestBed com **fake** de `IAccountsApi` (classe que estende o contrato, como no back-end) |
| Componente | renderização e interação | TestBed + Vitest (jsdom), com stores e APIs falsos |
| Interceptores | header, renovação única e repetição da chamada | `provideHttpClientTesting` |
| E2E | — | Fora do escopo por enquanto. Reavaliar (Playwright) quando os fluxos principais existirem |

## 10. Configuração do TypeScript e do Angular

- `tsconfig`: `strict` completo, `noImplicitOverride`, `noPropertyAccessFromIndexSignature`, `noFallthroughCasesInSwitch`.
- `angularCompilerOptions`: `strictTemplates`, `strictInjectionParameters`, `strictInputAccessModifiers`.
- Orçamento de bundle no `angular.json` (*budgets*): o bundle inicial gera aviso acima de 600 kB (o CSS dos 35 temas pesa cerca de 130 kB, 18 kB comprimido) e derruba o build acima de 1 MB.
- Todas as features carregadas sob demanda (`loadChildren`).

## 11. Pendências deste documento

- [x] Biblioteca de gráficos (fase 6): nenhuma; barras em CSS.
- [x] Pacote `@financeiro/shared` (ESM) funcionando no build e nos testes do Angular e do Nest (fase 0).
- [x] Proxy do `ng serve` (`proxy.conf.json`, `/api` → `localhost:3000`) validado com a API local (fase 0).
