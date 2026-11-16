# 04 — Banco de dados

> Rascunho · 2026-11-16 · Base: [especificação, seção 8](../especificacao.md#8-modelo-de-dados-visão-lógica) e [02 — Back-end](02-backend.md).
> Diagramas: [modelo de dados (ER)](diagramas/modelo-de-dados.md) · [backup e restauração](diagramas/sequencia/job-backup.md).
> Documentação do Supabase consultada em nov/2026 (fluxo local, schemas declarativos, segurança da Data API, backups).

## 1. Princípios

1. **O banco inteiro está no Git.** Toda mudança de estrutura, permissão, função ou trigger é uma migration. Ninguém altera produção pelo painel.
2. **O banco é a última linha de defesa.** O back-end valida tudo, mas o banco também garante a integridade: `NOT NULL`, `CHECK`, FKs, unicidade, permissões e auditoria. Um bug no back-end não pode gravar dado inválido.
3. **Só o back-end acessa.** Nenhuma tabela é exposta para `anon` ou `authenticated`. O `supabase-js` do back-end usa a chave secreta (`service_role`).
4. **Regra de negócio fica no back-end.** As funções SQL garantem atomicidade e integridade, nada além disso (ver [02 — Back-end, 4.4](02-backend.md#44-operações-atômicas-várias-tabelas)).

## 2. Estrutura da pasta `supabase/`

```
supabase/
├─ config.toml                 # stack local, bucket de Storage, seed
├─ migrations/                 # <timestamp>_<descricao>.sql — fonte da verdade
├─ tests/                      # testes pgTAP (supabase test db)
│  ├─ 001_security.test.sql
│  ├─ 002_audit.test.sql
│  └─ ...
├─ seed.sql                    # só para o ambiente local
└─ snippets/                   # consultas úteis (não executadas automaticamente)
```

Os tipos gerados ficam em `backend/src/database/types.ts` (ver [01 — Monorepo](01-monorepo.md)).

## 3. Migrations

### 3.1 Abordagem: migrations escritas à mão

O Supabase oferece dois caminhos: **schemas declarativos** (`supabase/schemas/*.sql` com o estado desejado, e o `db diff` gera a migration) ou **migrations imperativas** (`supabase migration new` e o SQL escrito à mão).

**Decisão: migrations escritas à mão.** O diff do Supabase (baseado no `migra`) não acompanha justamente o que este projeto mais usa:

| Não detectado pelo diff | Uso aqui |
|---|---|
| `grant`/`revoke` (e duplica grants de *default privileges*) | Todas as tabelas revogam acesso de `anon`/`authenticated` |
| `comment on` | Documentação das tabelas e colunas |
| `insert`/`update` (DML) | Dados de referência e correções de dados |
| `alter policy`, privilégios por coluna | — |

Com dois formatos (declarativo + migrations para as exceções), metade do schema ficaria fora do "estado desejado", e o ganho sumiria. A visão do estado atual vem do **[diagrama ER](diagramas/modelo-de-dados.md)** e dos **tipos gerados**.

### 3.2 Regras

- **Nome do arquivo**: `<timestamp>_<verbo>_<objeto>.sql`, em inglês. Ex.: `20261201120000_create_accounts.sql`, `20270110090000_add_due_day_to_commitments.sql`.
- **Uma migration por mudança lógica**: a tabela vem com índices, grants, comentários e trigger de auditoria no mesmo arquivo.
- **Migration aplicada não se edita.** Correção é uma nova migration.
- **Compatível com o código anterior** (o deploy aplica as migrations antes do código, ver [01 — Monorepo](01-monorepo.md)). Mudanças destrutivas vão em duas etapas (*expand/contract*):
  1. adicionar a coluna nova (nula) e passar o código a escrever nela;
  2. numa entrega seguinte, preencher os dados antigos, tornar `NOT NULL` e remover o que sobrou.
- **Nada de `drop table`/`drop column` com dados** sem backup recente confirmado e um item no PR explicando o motivo.
- **Produção só pelo CI** (`deploy.yml` → `supabase db push`). Nunca `db push` da máquina local.

### 3.3 Fluxo do dia a dia

| Passo | Comando (raiz) | O que faz |
|---|---|---|
| 1 | `npm run db:new -- create_accounts` | Cria `supabase/migrations/<timestamp>_create_accounts.sql` vazio |
| 2 | — | Escreve o SQL seguindo o modelo da seção 5 |
| 3 | `npm run db:reset` | Recria o banco local do zero: migrations + `seed.sql` |
| 4 | `npm run db:test` | Roda os testes pgTAP (`supabase test db`) |
| 5 | `npm run db:types` | `supabase gen types typescript --local --schema public > backend/src/database/types.ts` |
| 6 | — | Commit da migration, dos testes e do `types.ts` **juntos** |

> O script `db:diff` previsto no [01 — Monorepo](01-monorepo.md) sai da lista; entram `db:new` e `db:test`.

No PR, o `db-check.yml` repete os passos 3 a 5 e falha se o `types.ts` gerado for diferente do commitado.

## 4. Convenções de schema

### 4.1 Nomes

| Objeto | Padrão | Exemplo |
|---|---|---|
| Tabela | plural, `snake_case` | `transaction_items` |
| Coluna FK | `<entidade no singular>_id` | `account_id` |
| Chave primária | `<tabela>_pkey` (padrão do Postgres) | `accounts_pkey` |
| FK | `<tabela>_<coluna>_fkey` (padrão) | `accounts_owner_id_fkey` |
| Índice | `<tabela>_<colunas>_idx` | `transactions_account_id_transaction_date_idx` |
| Único | `<tabela>_<colunas>_key` | `subcategories_category_id_name_key` |
| Check | `<tabela>_<regra>_check` | `transactions_reference_month_first_day_check` |
| Enum | singular, `snake_case` | `account_type` |
| Função RPC | verbo + objeto | `create_transaction_with_items` |
| Função interna | schema `private` | `private.write_audit_log()` |

### 4.2 Tipos

| Dado | Tipo | Regra |
|---|---|---|
| Identificador | `uuid` | Gerado no back-end (UUID v7, ordenável). Exceção: `audit_logs.id`, `bigint generated always as identity` (gerado pelo trigger) |
| Dinheiro | `bigint` | Centavos, sufixo `_cents`. Nunca `numeric`/`float` |
| Taxa (juros, %) | `numeric(9,6)` | Ex.: `annual_rate`. Nunca usada para guardar dinheiro |
| Data de negócio | `date` | Já no fuso `America/Sao_Paulo` (o back-end converte) |
| Mês de competência | `date` | Sempre o dia 1. `CHECK (reference_month = date_trunc('month', reference_month)::date)` |
| Momento | `timestamptz` | Gravado em UTC. O fuso do banco continua UTC |
| Texto | `text` | Limites de tamanho com `CHECK (char_length(x) <= n)` em campos digitados pelo usuário |
| Conjunto fixo de valores | `enum` do Postgres | Gera união de strings no `types.ts`. Valor novo: `alter type ... add value` numa migration própria (o valor não pode ser usado na mesma transação) |
| Estrutura flexível | `jsonb` | Só onde a estrutura varia de verdade (`rules.conditions`, `audit_logs.old_data`, dados brutos do Pluggy) |

### 4.3 Colunas obrigatórias

Toda tabela de negócio tem:

```sql
id          uuid        primary key,
created_at  timestamptz not null,
created_by  uuid        not null references public.users (id),
updated_at  timestamptz not null,
updated_by  uuid        not null references public.users (id)
```

- O back-end preenche as quatro colunas (com `IClock` e o `RequestContext`).
- Um trigger `before update` impede mudar `id`, `created_at` e `created_by` (seção 6.3).
- Exceções:
  - `users.created_by`/`updated_by` aceitam `NULL` para o cadastro inicial feito por script.
  - Os jobs (sync do Open Finance, lembretes) gravam com o usuário dono do dado (ex.: o dono da conexão), nunca com `NULL`.
  - `audit_logs` não tem colunas de auditoria (ele **é** a auditoria).

### 4.4 Arquivamento e unicidade

- Tabelas com histórico têm `archived_at timestamptz null`. Não existe `DELETE` nelas (o back-end não faz, e a seção 6.4 bloqueia no banco).
- A unicidade vale **só entre os ativos**, com índice único parcial. Assim é possível arquivar "Academia" e criar outra "Academia" depois:

  ```sql
  create unique index subcategories_category_id_name_key
    on public.subcategories (category_id, lower(name))
    where archived_at is null;
  ```

- FKs podem apontar para registros arquivados (o histórico continua válido).

### 4.5 Índices

- **Toda FK tem índice** (o Postgres não cria sozinho).
- Índices para os filtros comuns: `transactions (account_id, transaction_date desc)`, `transactions (reference_month)`, `transactions (review_status) where review_status = 'pending'`.
- `UNIQUE (source, external_id)` em `transactions` garante a idempotência da importação do Open Finance.
- Índice novo só com consulta real que precise dele (verificado com `explain analyze`).

### 4.6 Concorrência entre os dois usuários

Os dois podem editar a mesma transação ao mesmo tempo. Para não sobrescrever a edição do outro sem perceber, as atualizações usam **`updated_at` como versão** (*optimistic locking*):

```sql
update public.transactions
   set description = $1, updated_at = $2, updated_by = $3
 where id = $4 and updated_at = $5;  -- valor que o front recebeu na leitura
```

Se nenhuma linha for afetada, o repositório lança `ConcurrentModificationException` (HTTP 409, "Este registro foi alterado por outra pessoa. Recarregue e tente de novo."). Isso entra em [02 — Back-end](02-backend.md) como exceção de domínio nova.

## 5. Modelo de migration

Exemplo completo de uma tabela, com tudo o que toda tabela precisa:

```sql
-- 20261201120000_create_accounts.sql

create type public.account_type as enum
  ('checking', 'credit_card', 'investment', 'benefit', 'financing');

create table public.accounts (
  id                     uuid        primary key,
  owner_id               uuid        references public.users (id),  -- null = conta do casal (ex.: financiamento)
  institution_id         uuid        not null references public.institutions (id),
  type                   public.account_type not null,
  nickname               text        not null check (char_length(nickname) between 1 and 60),
  opening_balance_cents  bigint      not null default 0,
  opening_balance_date   date        not null,
  archived_at            timestamptz,
  created_at             timestamptz not null,
  created_by             uuid        not null references public.users (id),
  updated_at             timestamptz not null,
  updated_by             uuid        not null references public.users (id)
);

comment on table public.accounts is 'Contas bancárias, cartões, investimentos, benefícios e financiamentos.';
comment on column public.accounts.opening_balance_cents is 'Saldo na data de abertura no app, em centavos.';

create index accounts_owner_id_idx       on public.accounts (owner_id);
create index accounts_institution_id_idx on public.accounts (institution_id);
create unique index accounts_owner_id_nickname_key
  on public.accounts (owner_id, lower(nickname)) nulls not distinct  -- "Conta Itaú" pode existir para cada dono
  where archived_at is null;

-- segurança (seção 7)
alter table public.accounts enable row level security;
revoke all on table public.accounts from public, anon, authenticated;
grant select, insert, update on table public.accounts to service_role;   -- sem delete

-- auditoria (seção 6)
select private.enable_auditing('public.accounts');
```

`private.enable_auditing(tabela, colunas_omitidas)` é um helper criado na primeira migration. Ele liga os triggers de auditoria e de proteção numa linha só, para nenhuma tabela ficar sem.

## 6. Auditoria

### 6.1 O que é gravado

| Tabela | Colunas de auditoria | Trigger de log (`audit_logs`) | Colunas omitidas do log |
|---|---|---|---|
| Tabelas de negócio | sim | sim | — |
| `users` | sim | sim | `hashed_password` |
| `provider_credentials` | sim | sim | `encrypted_client_secret` |
| `refresh_tokens`, `password_reset_tokens` | sim | **não** (alto volume, dado sensível, sem valor de negócio) | — |
| `audit_logs` | não | não | — |
| `sync_runs`, `notifications` | sim | não (são registros de sistema) | — |

### 6.2 Trigger de log

```sql
create function private.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  omitted text[] := coalesce(tg_argv::text[], '{}');
  old_row jsonb  := case when tg_op <> 'INSERT' then to_jsonb(old) - omitted end;
  new_row jsonb  := case when tg_op <> 'DELETE' then to_jsonb(new) - omitted end;
begin
  if tg_op = 'UPDATE' and old_row = new_row then
    return null;                                  -- nada relevante mudou
  end if;

  insert into public.audit_logs
    (table_name, record_id, operation, user_id, occurred_at, old_data, new_data)
  values (
    tg_table_name,
    coalesce(new_row, old_row) ->> 'id',
    lower(tg_op),
    coalesce(new_row ->> 'updated_by', old_row ->> 'updated_by')::uuid,
    now(),
    old_row,
    new_row
  );
  return null;
end;
$$;
```

- É um trigger `after insert or update or delete ... for each row`.
- O `user_id` vem do `updated_by` do próprio registro. Por isso o back-end **sempre** preenche `updated_by`, inclusive nos jobs.
- `audit_logs` só recebe `insert` e `select` (`grant` sem `update`/`delete`). Ninguém, nem o back-end, altera o log.

### 6.3 Proteção das colunas de criação

Um trigger `before update` (`private.protect_immutable_columns`) lança erro se `id`, `created_at` ou `created_by` mudarem. Isso evita que um `update` com o objeto inteiro reescreva a criação.

### 6.4 Bloqueio de `DELETE`

Em tabelas com histórico (as que têm `archived_at`), o `service_role` não recebe `grant delete`. Tabelas de composição apagáveis, como `transaction_items` e `split_shares` (recriadas na edição de uma transação dentro de uma função RPC), recebem `delete`, e o trigger registra o estado anterior no log.

### 6.5 Privacidade no log

O log guarda tudo, inclusive os gastos de mesada. Quem aplica a regra P2 é o back-end, na leitura (`AllowancePrivacyPolicy`): eventos de itens em subcategorias privadas de outro usuário não são devolvidos.

## 7. Segurança e permissões

O `supabase-js` fala com o banco pela **Data API (PostgREST)**, mesmo com a chave secreta. Por isso a Data API continua ligada e o controle é por **grants**:

| Medida | Como |
|---|---|
| Sem grants automáticos | Primeira migration revoga os *default privileges* do schema `public` para `anon`, `authenticated` e `service_role` (tabelas, funções e sequências), seguindo a documentação de segurança da Data API. Daí em diante, cada tabela/função recebe grant explícito |
| Só `service_role` acessa | Cada tabela: `revoke all ... from public, anon, authenticated` + `grant` mínimo para `service_role` |
| RLS ligado sem políticas | `enable row level security` em todas as tabelas. Bloqueia `anon`/`authenticated` mesmo se um grant escapar. O `service_role` ignora RLS |
| Funções | `revoke execute ... from public, anon, authenticated` + `grant execute ... to service_role` |
| Schema `private` | Funções de trigger e helpers. Não é exposto pela Data API e não recebe grants |
| GraphQL desligado | `drop extension if exists pg_graphql` (o app não usa, e a introspecção revelaria o schema) |
| `search_path` fixo | Toda função usa `set search_path = ''` e nomes qualificados (`public.accounts`) |
| `security definer` | Só nas funções de trigger de `private`, que precisam gravar em `audit_logs`. As RPCs são `security invoker` |

Os testes pgTAP (seção 10) verificam essas regras para **todas** as tabelas, então uma tabela nova sem RLS ou com grant indevido quebra o CI.

## 8. Funções SQL (RPC)

Modelo:

```sql
create function public.create_transaction_with_items(
  p_transaction jsonb,
  p_items       jsonb,
  p_split_shares jsonb,
  p_audit       jsonb            -- { "user_id": ..., "at": ... }
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- 1. insere a transação
  -- 2. insere os itens
  -- 3. insere o rateio
  -- 4. confere a integridade (soma dos itens = valor da transação)
  if (...) <> (...) then
    raise exception using
      errcode = 'P0001',
      message = 'TRANSACTION_ITEMS_SUM_MISMATCH';
  end if;
  return (p_transaction ->> 'id')::uuid;
end;
$$;

revoke execute on function public.create_transaction_with_items from public, anon, authenticated;
grant  execute on function public.create_transaction_with_items to service_role;
```

- A função roda numa transação só: um erro em qualquer passo desfaz tudo.
- Os IDs e as colunas de auditoria vêm do back-end (`IIdGenerator`, `IClock`), como nas escritas comuns.
- Erros de integridade usam `errcode = 'P0001'` e uma **chave** em `message` (em inglês, `SCREAMING_SNAKE_CASE`). O repositório converte a chave numa exceção de domínio, e o filtro global traduz para pt-BR.
- Leituras agregadas pesadas (relatórios, totais do mês) também podem ser funções `stable`, que devolvem só os números. A regra de privacidade continua no back-end.

### 8.1 Erros do Postgres → exceções de domínio

| SQLSTATE | Significado | Exceção |
|---|---|---|
| `23505` | unicidade | `EntityAlreadyExistsException` |
| `23503` | FK inexistente | `EntityNotFoundException` (da entidade referenciada) |
| `23514` | `CHECK` violado | `ValidationException` (indica bug: o DTO deveria ter barrado) |
| `P0001` + chave | regra de integridade da função | exceção mapeada pela chave |
| outro | — | `DatabaseException` (logada com detalhes, resposta genérica) |

## 9. Dados iniciais

| Dado | Onde | Por quê |
|---|---|---|
| Usuários, contas e transações de teste | `supabase/seed.sql` | Só local. Senha de teste com o pepper de desenvolvimento. Nunca vai para produção (`db push` não roda o seed) |
| Instituições (Nubank, Itaú, Santander, Mercado Pago, Caju, Caixa) | migration com `insert` | Dado de referência, igual em todos os ambientes |
| Os dois usuários reais | script do back-end (`npm run user:create -w backend`), rodado uma vez | A senha não pode ficar em arquivo versionado |
| Categorias iniciais | tela do app (ou um script de carga opcional) | São do casal e totalmente editáveis (P4) |

## 10. Testes do banco (pgTAP)

`supabase test db` roda os arquivos `supabase/tests/*.test.sql` no banco local. Entram no `db-check.yml`.

| Arquivo | Verifica |
|---|---|
| `001_security.test.sql` | Para **toda** tabela de `public`: RLS ligado, `anon`/`authenticated` sem nenhum privilégio, `service_role` sem `delete` nas tabelas com `archived_at`. Para toda função de `public`: `execute` só para `service_role`. `pg_graphql` ausente |
| `002_audit.test.sql` | Toda tabela de negócio tem os triggers de auditoria e proteção. Insert/update/delete geram linha em `audit_logs`. Colunas omitidas não aparecem. `audit_logs` rejeita update/delete |
| `003_constraints.test.sql` | `reference_month` só aceita dia 1. Unicidade parcial permite recriar um nome arquivado |
| `1xx_<funcao>.test.sql` | Cada função RPC: caminho feliz e atomicidade (erro no meio não deixa sobras) |

As consultas de segurança usam o catálogo (`pg_tables`, `has_table_privilege`, `pg_trigger`), então cobrem automaticamente as tabelas futuras.

## 11. Storage

- Um bucket **privado**, `attachments`, declarado no `config.toml` (local) e criado em produção por migration.
- Limite de tamanho (10 MB) e tipos permitidos (PDF, JPG, PNG, HEIC) configurados no bucket **e** validados no back-end.
- Caminho: `<entidade>/<aaaa>/<mm>/<uuid>.<ext>`. O nome original do arquivo fica só em `attachments.file_name`, nunca no caminho.
- Download só por URL assinada de curta duração (5 min), gerada pelo back-end depois de checar a permissão (inclusive P2).
- Arquivo de anexo arquivado continua no bucket (histórico).

## 12. Limites do plano gratuito

| Limite (Supabase Free) | Impacto | Mitigação |
|---|---|---|
| Banco de 500 MB | Folgado para dois usuários por anos | Acompanhar no painel; o `backup.yml` registra o tamanho do dump |
| Storage de 1 GB | Comprovantes em foto podem crescer | Front-end reduz imagens antes do upload |
| Projeto **pausa após 7 dias sem atividade** | App fora do ar | Os crons diários da Vercel e o backup diário acessam o banco todo dia |
| Sem backup gerenciado | Perda total se o projeto for apagado | Backup próprio (seção 13) |

## 13. Backup e restauração

### 13.1 Destino (recomendação)

**Releases de um repositório privado dedicado** (`guindani-davi/financeiro-backups`):
- Cada backup vira uma release com um arquivo anexado. Releases podem ser apagadas, então a retenção funciona de verdade (num repositório comum, arquivos apagados continuam no histórico do Git para sempre).
- Anexo de até 2 GB, sem prazo de expiração (os artefatos do Actions expiram em no máximo 90 dias).
- O acesso usa um *fine-grained token* com permissão só de `contents: write` nesse repositório.

### 13.2 Criptografia

- Ferramenta: [`age`](https://age-encryption.org/).
- O workflow só tem a **chave pública** (secret `BACKUP_AGE_RECIPIENT`). A **chave privada** fica fora do GitHub, no gerenciador de senhas do Davi, com uma cópia impressa ou offline.
- Mesmo que o GitHub inteiro vaze, os backups continuam ilegíveis.

### 13.3 `backup.yml` (diário, 06:00 UTC)

1. `supabase db dump --db-url "$SUPABASE_DB_URL"` três vezes: `--role-only` (`roles.sql`), schema (`schema.sql`) e `--data-only --use-copy` (`data.sql`).
2. Script `scripts/backup-storage.ts` baixa todos os arquivos do bucket `attachments` com o `supabase-js`.
3. Gera `manifest.json` com a data, o hash da última migration, a contagem de linhas por tabela e a soma de `amount_cents` das transações. Esses números são usados no teste de restauração.
4. `tar` + `zstd` → `age -r $BACKUP_AGE_RECIPIENT` → `backup-AAAA-MM-DD.tar.zst.age`.
5. Cria a release `daily-AAAA-MM-DD`. No dia 1, cria também `monthly-AAAA-MM`.
6. Retenção: apaga releases `daily-*` com mais de 30 dias. As `monthly-*` ficam para sempre.
7. Se algum passo falhar, o GitHub manda e-mail (notificação padrão de workflow com falha).

`SUPABASE_DB_URL` usa o **pooler em modo sessão** (IPv4), porque a conexão direta do Supabase é só IPv6, e os runners do GitHub não têm IPv6.

### 13.4 `backup-restore-test.yml` (mensal, e manual)

1. Baixa a release mais recente e descriptografa com a chave privada (secret `BACKUP_AGE_IDENTITY`, só neste workflow, que só roda na `main`).
2. `supabase start` no runner (banco limpo e descartável).
3. Restaura, como na documentação do Supabase:

   ```bash
   psql --single-transaction --variable ON_ERROR_STOP=1 \
     --file roles.sql --file schema.sql \
     --command 'SET session_replication_role = replica' \
     --file data.sql --dbname "$LOCAL_DB_URL"
   ```

   `session_replication_role = replica` desliga os triggers durante a carga, para a auditoria não duplicar o log.
4. Compara contagens e somas com o `manifest.json` e confere que o número de arquivos do Storage bate. Qualquer diferença falha o workflow.

> **Trade-off:** a chave privada precisa estar num secret para o teste automático funcionar. A alternativa é rodar o teste de restauração à mão, uma vez por mês, com a chave guardada só fora do GitHub. **A decidir**; a recomendação é o teste automático, porque um backup que nunca foi restaurado não é confiável.

### 13.5 Runbook: restaurar produção

1. Confirmar o problema e **parar as escritas**: remover o deploy de produção na Vercel ou ativar o modo manutenção.
2. Escolher o backup (`gh release list -R guindani-davi/financeiro-backups`), baixar e descriptografar com a chave privada.
3. Restaurar primeiro no Supabase **local** e conferir os dados.
4. Num projeto Supabase **novo**, restaurar com o comando da seção 13.4 (sem o `supabase start`) e subir os arquivos do Storage com o script `scripts/restore-storage.ts`.
5. Atualizar `SUPABASE_URL`, `SUPABASE_SECRET_KEY` e `SUPABASE_DB_URL` na Vercel e no GitHub, e reimplantar.
6. Conferir os saldos de cada conta no app contra os bancos. Os dados entre o backup e o incidente voltam pela reimportação do Open Finance, mais os ajustes manuais refeitos.

## 14. Pendências deste documento

- [ ] Confirmar o destino dos backups (recomendação: releases de repositório privado).
- [ ] Teste de restauração automático (chave em secret) ou manual.
- [ ] Validar na fase 0: criação do bucket por migration em produção, versão do Postgres do projeto e conexão do `db dump` pelo pooler.
