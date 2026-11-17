# 01 — Monorepo

> Rascunho · 2026-11-16

## 1. Estrutura

```
financeiro/
├─ backend/                     # NestJS (API)
│  ├─ src/
│  ├─ .env.example
│  ├─ nest-cli.json
│  ├─ package.json
│  ├─ tsconfig.json
│  ├─ tsconfig.build.json
│  └─ vitest.config.ts
├─ frontend/                    # Angular (SPA)
│  ├─ src/
│  ├─ angular.json
│  ├─ package.json
│  └─ tsconfig*.json
├─ packages/
│  └─ shared/                   # @financeiro/shared — contratos compartilhados
│     ├─ src/
│     ├─ package.json
│     └─ tsconfig.json
├─ supabase/
│  ├─ config.toml
│  ├─ migrations/               # schema versionado
│  └─ seed.sql
├─ docs/
├─ .github/workflows/
├─ .husky/
├─ .editorconfig
├─ .gitattributes
├─ .gitignore
├─ .nvmrc                       # versão do Node (24)
├─ .prettierrc
├─ .prettierignore
├─ .secretlintrc.json
├─ .secretlintignore
├─ package.json                 # raiz: workspaces e scripts
└─ vercel.json                  # serviços (frontend + backend) e cron
```

Mesma organização do `base-saas`: `backend`, `frontend` e `packages/*` como **npm workspaces**. A pasta `supabase/` fica na raiz porque o banco não pertence só ao back-end (o CI, os backups e os tipos gerados dependem dela).

## 2. Workspaces

| Workspace | Nome do pacote | Responsabilidade |
|---|---|---|
| `backend` | `backend` | API REST, regras de negócio, acesso ao banco, jobs |
| `frontend` | `frontend` | Interface (SPA Angular) |
| `packages/shared` | `@financeiro/shared` | **Modelos de domínio** (classes imutáveis), **interfaces de DTO**, **enums** e **value objects** (`Money`, `ReferenceMonth`) usados pelos dois lados |

Regras do `shared`:
- **Sem dependências de runtime** (nada de Nest, Angular, class-validator ou Supabase). Só TypeScript.
- Não contém regra que dependa de I/O. Value objects e cálculos puros (ex.: rateio com arredondamento) podem morar aqui, para front e back usarem a mesma regra.
- É compilado com `tsc` para `dist/` e consumido pelos outros workspaces como dependência `"@financeiro/shared": "*"`.
- **ESM** (`"type": "module"`, `module: nodenext`), validado na fase 0: o Nest 12 é ESM e o builder do Angular consome o mesmo `dist/`. Imports relativos levam a extensão `.js` (`'./money.js'`).

## 3. Ferramentas e versões

| Ferramenta | Uso | Onde fica |
|---|---|---|
| Node 24 (`.nvmrc`) | Runtime local, CI e Vercel | raiz |
| npm (workspaces) | Gerenciador de pacotes | raiz |
| TypeScript **6.0.x** | Linguagem, **`strict` completo** em todos os workspaces. O Angular 22 exige `>=6.0 <6.1`, por isso o TypeScript 7 fica para depois | cada workspace |
| NestJS **12** (ESM) | Back-end | `backend` |
| Angular **22** | Front-end | `frontend` |
| Tailwind CSS 4 | Estilos | `frontend` |
| Vitest | Testes unitários (back e front) | cada workspace |
| Prettier | Formatação (config única na raiz) | raiz |
| Secretlint | Detecção de segredos | raiz |
| Husky | Git hooks | raiz |
| Supabase CLI 3 (Postgres 17 local) | Banco local, migrations, tipos, dump | **devDependency da raiz** |
| Vercel CLI | Deploy e ambiente local | global |

### 3.1 Prettier (raiz)

```json
{
  "singleQuote": true,
  "trailingComma": "all",
  "printWidth": 100,
  "overrides": [{ "files": "*.html", "options": { "parser": "angular" } }]
}
```

`.prettierignore`: `dist/`, `coverage/`, `backend/src/database/types.ts` (gerado), `supabase/.temp/`, `package-lock.json` e **`*.md`**. A documentação fica de fora porque o Prettier alinharia todas as tabelas com espaços, o que atrapalha a edição à mão.

### 3.2 Secretlint

- Regra recomendada (`@secretlint/secretlint-rule-preset-recommend`, embutida no Secretlint 14), que cobre chaves de AWS, GCP, GitHub, npm, Slack, chaves privadas, URLs com senha etc.
- Regra extra com padrões próprios: chaves do Supabase (`sb_secret_`), Resend (`re_`) e JWT longos.
- `.secretlintignore`: `package-lock.json`, `dist/`, `backend/src/database/types.ts`.

## 4. Scripts da raiz

| Script | O que faz |
|---|---|
| `dev` | Compila o `shared` e sobe back e front em paralelo (`concurrently`) |
| `dev:backend` / `dev:frontend` | Sobe só um lado |
| `build` | `shared` → `backend` → `frontend` |
| `build:shared` | Compila o `shared` |
| `test` | Vitest (unitários) no shared, no back e no front |
| `test:e2e -w backend` | Testes e2e da API contra o Supabase local |
| `user:create -w backend` | Cadastra um usuário pelo terminal |
| `format` / `format:check` | Prettier escrevendo / só verificando |
| `secrets:check` | Secretlint no repositório inteiro |
| `db:start` / `db:stop` | Supabase local |
| `db:reset` | Recria o banco local a partir das migrations + seed |
| `db:new -- <nome>` | Cria uma migration vazia (`supabase migration new`); o SQL é escrito à mão ([04](04-banco-de-dados.md#3-migrations)) |
| `db:test` | Testes pgTAP do banco (`supabase test db`) |
| `db:types` | Gera `backend/src/database/types.ts` (`scripts/generate-db-types.mjs`: formata com o Prettier e só sobrescreve se a geração der certo) |

## 5. Git hooks (Husky)

| Hook | Comandos |
|---|---|
| `pre-commit` | Prettier `--check` e Secretlint **apenas nos arquivos staged** (via `lint-staged`) |
| `pre-push` | `npm run format:check`, `npm run secrets:check`, `npm test` |

## 6. Fluxo de trabalho no Git

- `main` sempre implantável: todo merge nela vai para produção.
- Trabalho em branches curtas (`feat/...`, `fix/...`, `docs/...`) com **pull request para a `main`**, para o CI validar antes do deploy.
- Mensagens no padrão **Conventional Commits**, em português (`feat: adiciona cadastro de contas`).
- Proteção da `main` no GitHub: exige CI verde para fazer merge.
- As actions são fixadas pelo **SHA do commit** (com a versão num comentário), para uma tag movida não trocar o código executado no CI.

## 7. CI/CD (GitHub Actions)

| Workflow | Gatilho | Passos |
|---|---|---|
| `ci.yml` (**pronto**) | PR e push na `main` | install → `format:check` → `secrets:check` → build do `shared` → testes (back e front) → build (back e front) |
| `db-check.yml` (**pronto**) | PR e push na `main` | `supabase start` → `db reset` (valida migrations e seed) → `supabase test db` (pgTAP) → testes e2e da API → gera tipos e **falha se `types.ts` divergir** |
| `deploy.yml` | push na `main` | `supabase db push` em produção → deploy na Vercel (`vercel deploy --prod` com token) |
| `backup.yml` | agendado (diário) | dump do banco + cópia do Storage → criptografa com `age` → release no repositório privado de backups ([04, seção 13](04-banco-de-dados.md#13-backup-e-restauração)) |
| `backup-restore-test.yml` | agendado (mensal) e manual | restaura o último backup num Supabase local no runner e confere com o `manifest.json` |

**Ordem do deploy:** primeiro as migrations e depois o código. Por isso as migrations precisam ser **compatíveis com a versão anterior do código** (ex.: adicionar coluna nula antes de passar a exigi-la).

A integração automática Git → Vercel fica **desligada**; o deploy acontece só pelo `deploy.yml`, depois das migrations.

## 8. Deploy na Vercel

Um **único projeto Vercel** com dois **Services** (recurso da Vercel para várias aplicações no mesmo projeto) e o mesmo domínio `*.vercel.app`:

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "services": {
    "frontend": { "root": "frontend/" },
    "backend": { "root": "backend/" }
  },
  "rewrites": [
    { "source": "/api/(.*)", "destination": { "service": "backend" } },
    { "source": "/(.*)", "destination": { "service": "frontend" } }
  ],
  "crons": [
    { "path": "/api/jobs/open-finance-sync", "schedule": "0 9 * * *" },
    { "path": "/api/jobs/daily-reminders", "schedule": "0 11 * * *" }
  ]
}
```

- **NestJS** tem suporte nativo na Vercel: o `main.ts` com `app.listen` é detectado e roda como função. A API usa o prefixo global `/api`.
- **Angular** é publicado como site estático (SPA). O rewrite para `index.html` cuida das rotas do front.
- **Mesmo domínio** para front e API: sem CORS e com a opção de usar cookies *first-party* no futuro.
- **Cron** da Vercel chama endpoints `/api/jobs/*`, protegidos pelo header `Authorization: Bearer <CRON_SECRET>`, que a Vercel envia automaticamente.
- ⚠️ Validar na fase 0:
  - se Services está disponível no plano Hobby;
  - o nome de entrypoint aceito para o Nest (`src/main.ts`);
  - o limite de cron do Hobby (frequência diária).
  
  Plano B: dois projetos Vercel, com rewrite do front para a URL da API.

## 9. Variáveis de ambiente

| Variável | Onde | Uso |
|---|---|---|
| `NODE_ENV` | back | `development` / `production` |
| `SUPABASE_URL`, `SUPABASE_SECRET_KEY` | back | Acesso ao banco e ao Storage |
| `PASSWORD_PEPPER`, `BCRYPT_COST` | back | Pepper (mín. 32 caracteres) e custo do bcrypt (14 em produção) |
| `JWT_SECRET`, `ACCESS_TOKEN_TTL_SECONDS` | back | Access token (padrão: 15 minutos) |
| `REFRESH_TOKEN_TTL_DAYS`, `PASSWORD_RESET_TTL_MINUTES` | back | Validade do refresh token (30 dias) e do link de redefinição (60 minutos) |
| `ENCRYPTION_KEY` | back | Criptografia de segredos de terceiros (Pluggy) |
| `EMAIL_PROVIDER`, `RESEND_API_KEY`, `EMAIL_FROM` | back | E-mails: `log` em desenvolvimento, `resend` (obrigatório) em produção |
| `APP_URL` | back | Links nos e-mails |
| `CRON_SECRET` | back | Autenticação dos jobs |

- Local: `backend/.env` (ignorado pelo Git), a partir do `backend/.env.example` (versionado, sem valores).
- Produção: variáveis do projeto na Vercel. Segredos do CI: *secrets* do GitHub.
- Validação **na inicialização**: uma classe de configuração com `class-validator` derruba a API se faltar ou estiver inválida alguma variável.
