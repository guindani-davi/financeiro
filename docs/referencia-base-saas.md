# Referência: padrões do repositório `base-saas`

> Estudo de 2026-11-16 do repositório `guindani-davi/base-saas` (7 commits, último em ago/2026, esqueleto incompleto).
> Objetivo: registrar a organização e o padrão de código que o Davi considera ideais, como ponto de partida para a fase de arquitetura deste projeto.

---

## 1. Visão geral

| Aspecto | No `base-saas` |
|---|---|
| Monorepo | **npm workspaces**: `backend`, `frontend`, `packages/*` |
| Back-end | **NestJS 11**, Express, TypeScript (`module: nodenext`, target ES2023) |
| Front-end | **Angular 21** (standalone, signals, builder `@angular/build:application`), **Tailwind CSS 4** via PostCSS. Ainda é só o scaffold do CLI |
| Contratos compartilhados | `packages/shared` (`@base-saas/shared`): modelos (classes), interfaces de DTO e enums, compilado com `tsc` |
| Banco | **Supabase** (Postgres 17), migrations com Supabase CLI e tipos gerados (`supabase gen types` → `backend/src/database/types.ts`) |
| Acesso a dados | **supabase-js** com a chave secreta, encapsulado em repositórios. Sem ORM |
| Testes | **Vitest** no back e no front (o Angular usa o builder `@angular/build:unit-test` + jsdom) |
| Formatação | **Prettier** (back: aspas simples e trailing comma; front: `printWidth` 100, parser Angular para HTML). Sem ESLint configurado |
| Editor | `.editorconfig` com 2 espaços; VS Code com *format on save* e *organize imports* on save |
| Ferramentas de IA | `.vscode/mcp.json` com o MCP local do Supabase (somente leitura) e o MCP do Angular CLI |
| E-mail | Resend |

Scripts da raiz: `dev` (compila o shared e sobe back + front com `concurrently`), `dev:backend`, `dev:frontend`, `build:shared`, `db:types`.

---

## 2. Back-end — estrutura por módulo de domínio

Cada domínio é uma pasta com subpastas por **papel**. Cada artefato fica em sua própria pasta, e há uma separação explícita entre **contrato (classe abstrata)** e **implementação**:

```
src/<dominio>/
├─ <dominio>.module.ts
├─ controllers/
│  ├─ i.<dominio>.controller.ts            # classe abstrata (contrato)
│  └─ implementations/<dominio>.controller.ts
├─ services/
│  ├─ i.<dominio>.service.ts
│  └─ implementations/<dominio>.service.ts
├─ repositories/
│  ├─ i.<dominio>.repository.ts
│  └─ implementations/<dominio>.repository.ts
├─ dtos/<operacao>/<operacao>.dto.ts         # ex.: dtos/create/create.dto.ts
├─ exceptions/<nome>/<nome>.exception.ts
├─ guards/<nome>/<nome>.guard.ts
└─ decorators/<nome>/<nome>.decorator.ts
```

Módulos transversais: `common` (exceções de domínio, filtro global, interceptors, modelos de resposta), `database` (cliente), `helpers` (data, UUID, ambiente), `email`.

### 2.1 Convenções observadas

- **Contrato como classe abstrata usada como token de DI.** `provide: IUsersService, useClass: UsersService`. O módulo exporta o contrato, nunca a implementação.
- **O contrato declara as dependências** como `protected readonly` e recebe-as no construtor. A implementação injeta com `@Inject(IToken)` explícito e repassa via `super(...)`.
- **Modificadores de acesso explícitos** em tudo (`public`, `private`, `protected readonly`). Propriedades atribuídas no corpo do construtor, sem *parameter properties*.
- **Camadas:**
  - **Controller**: só HTTP (rota, status, decorators) e delega ao service.
  - **Service**: regra de negócio; converte "não encontrado" (`null` vindo do repositório) em `EntityNotFoundException`.
  - **Repository**: acesso ao Supabase, monta `Insert`/`Update` tipados com `Database['public']['Tables'][...]`, converte erros do banco em `DatabaseException` e mapeia `Row` → modelo de domínio (`mapToEntity`).
- **IDs e timestamps gerados na aplicação** (`HelpersService.generateUUID()` = **UUID v7**; `getCurrentTimestamp()`), não por defaults do banco.
- **Auditoria nas tabelas**: `created_by`, `updated_by`, `created_at`, `updated_at`, preenchidos pelo repositório a partir do `JwtPayload`.
- **Exclusão lógica**: `is_active = false` em vez de `DELETE`.
- **DTOs**:
  - interfaces no `shared` (`CreateBody`, `GetParams`, `UpdateParams`/`UpdateBody`), reexportadas com alias por domínio (`CreateOrganizationBody`);
  - classes no back (`CreateBodyDTO implements CreateOrganizationBody`) com `class-validator`;
  - **tipos de campo derivados do modelo**: `email: User['email']`;
  - sufixos `BodyDTO` / `ParamsDTO` conforme a origem.
- **Modelos de domínio** são classes imutáveis no `shared` (`public readonly`, construtor posicional). Há variante segura para expor (`SafeUser` sem `hashedPassword`).
- **Erros**:
  - `DomainException` abstrata com `code` (enum `DomainExceptionCode` do shared), `messageKey`, `messageArgs` e `details`;
  - exceções concretas por caso (`EntityNotFoundException`, `InvalidCredentialsException`…);
  - `AllExceptionsFilter` global mapeia código → status HTTP e mensagem por chave (prepara i18n), e trata erros de validação.
- **Envelope de resposta**: `ResponseInterceptor` embrulha tudo em `{ data, timestamp }`; erros saem como `{ error, message, details?, timestamp }`. Há `PaginatedResponse<T>`.
- **Logging**: `LoggingInterceptor` (método, URL, status, duração) e o filtro (`warn` para 4xx; `error` + stack para 5xx), com o `Logger` do Nest.
- **Segurança**:
  - `JwtGuard` global (`APP_GUARD`) com decorator `@Public()` para liberar rotas; issuer/audience validados;
  - `@ExtractJwtPayload()` injeta o usuário;
  - senhas com **bcrypt + pepper** (custo 14 em produção, 4 em dev);
  - refresh tokens e tokens de reset guardados como **hash SHA-256**, com rotação no refresh;
  - `ValidationPipe` global com `whitelist` e `forbidNonWhitelisted`;
  - CORS restrito a `FRONTEND_URL`.
- **Configuração**: `@nestjs/config` global, `getOrThrow` para variáveis obrigatórias, `.env.example` versionado.
- **Imports**: caminhos relativos (sem alias), *organize imports* automático, `import type` quando aplicável.

### 2.2 Banco de dados

- Migrations nomeadas `AAAAMMDDhhmmss_create_<tabela>_table.sql`, no formato gerado pelo `supabase db diff` (provavelmente modeladas no Studio e depois exportadas).
- **RLS ativado** em todas as tabelas, sem políticas (acesso só pela chave secreta do back).
- Nomes em inglês, `snake_case`, tabelas no plural.
- PK `uuid` sem default; constraints e índices nomeados (`<tabela>_pkey`, `<tabela>_<coluna>_key`, `<tabela>_<coluna>_fkey`).
- `config.toml` com seed habilitado (`./seed.sql`, que ainda não existe).

### 2.3 CI (GitHub Actions)

| Workflow | Gatilho | O que faz |
|---|---|---|
| `backend-format.yml` | PR | `prettier --check` no back (usa `backend/.nvmrc`) |
| `db-types.yml` | PR | sobe o Supabase local, gera os tipos e **falha se `types.ts` divergir** do commitado |
| `db-preview.yml` | push em qualquer branch ≠ `main` | `supabase link` + `db push` no projeto **preview** |
| `db-prod.yml` | push em `main` | `supabase link` + `db push` no projeto **production** |

São dois projetos Supabase (preview e production). Os dois que aparecem pausados na conta são deste repositório.

---

## 3. Front-end

Ainda é o scaffold do Angular CLI: componente `App` standalone com `signal`, `provideRouter`, `provideBrowserGlobalErrorListeners`, Tailwind 4 importado em `styles.css`, Vitest com jsdom. Não há padrão de pastas, serviços HTTP nem estado definido. **Esta parte precisa ser desenhada do zero na fase de arquitetura.**

---

## 4. Problemas encontrados (não copiar)

| # | Onde | Problema |
|---|---|---|
| 1 | `auth.service.ts` (`login`/`refresh`) | `generateToken()` já devolve o **hash** do valor aleatório, que é enviado ao cliente **e** gravado sem novo hash. No `refresh`, o valor recebido é hasheado de novo, então **nunca bate** com o gravado e o refresh sempre falha. Além disso, o banco guarda exatamente o token que o cliente usa. |
| 2 | `auth.service.ts` (`runPasswordReset`) | Token de reset inválido lança `InvalidRefreshTokenException` em vez de uma exceção própria. |
| 3 | `auth.service.ts` (`startPasswordReset`) | E-mail inexistente gera 404 (`EntityNotFoundException`), o que **revela quais e-mails estão cadastrados**. |
| 4 | `app.module.ts` | `MembershipsModule` importado duas vezes (erro de compilação) e `OrganizationsModule` fora dos imports. |
| 5 | `organizations.controller.ts` | Usa `MembershipGuard`, `RolesGuard` e `RequiredRole`, que não existem nem são importados; `uploadLogoById` não tem `@UploadedFile()`. |
| 6 | Repositórios de auth | Erros do Supabase são ignorados em `insert`/`update` (sem checar `result.error`). |
| 7 | Tipagem dos DTOs | Senha em texto puro tipada como `User['hashedPassword']`, o que confunde os conceitos. |
| 8 | `tsconfig` do back | `noImplicitAny: false` e `strictPropertyInitialization: false`: o modo `strict` não está ligado por completo. |
| 9 | Migrations | `grant` total (inclusive `truncate`/`delete`) para `anon` e `authenticated`. O RLS sem políticas bloqueia, mas o ideal é revogar. |
| 10 | Front | `@angular/cli` 22 com `@angular/core` 21 (versões desalinhadas). |
| 11 | Geral | Sem ESLint, sem testes escritos e CI sem build nem testes. |

---

## 5. O que levar para o `financeiro` (proposta para discutir na fase de arquitetura)

**Manter:**
- monorepo com npm workspaces e pacote `shared` de contratos;
- módulos por domínio com contrato abstrato + implementação e DI pelo contrato;
- controller → service → repository, com mapeamento `Row` → modelo;
- supabase-js + tipos gerados + checagem no CI de que os tipos estão atualizados;
- `DomainException` + filtro global + envelope de resposta;
- auditoria (`created_by/at`, `updated_by/at`), RLS sem políticas, UUID v7;
- Prettier, `.editorconfig`, Vitest.

**Decidido em 2026-11-16:**
- Código e banco **em inglês**, como no `base-saas`.
- **Autenticação igual à do `base-saas`** (JWT + refresh token rotativo + reset por e-mail), com os bugs da seção 4 corrigidos. 2FA fica para depois.
- **bcrypt + pepper** para senhas.
- **Sem ESLint**; só Prettier.
- Ambientes **local + produção** (o `base-saas` tinha preview + production).

**Ajustar:**
- **Exclusão lógica**: trocar `is_active` por `archived_at` (timestamp), como está na especificação.
- **Auditoria completa**: além das colunas, a tabela `audit_logs` alimentada por trigger.
- **Ligar o `strict` completo** do TypeScript.
- **CI completo**: testes e build, além de formatação e tipos.
- **Deploy na Vercel**: o `base-saas` não tem nada sobre isso (`app.listen` tradicional). Precisa adaptar o Nest para função serverless.
- Avaliar tokens em **cookie `HttpOnly`** em vez do header `Authorization`.
