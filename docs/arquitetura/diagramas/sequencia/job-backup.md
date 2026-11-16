# Jobs de backup e teste de restauração

Workflows do GitHub Actions (não passam pela API). Detalhes em [04 — Banco de dados, seção 13](../../04-banco-de-dados.md#13-backup-e-restauração).

## `backup.yml` — diário

```mermaid
sequenceDiagram
    autonumber
    participant GH as GitHub Actions
    participant DB as Supabase Postgres (pooler)
    participant ST as Supabase Storage
    participant BR as financeiro-backups (releases)

    GH->>DB: supabase db dump --role-only / schema / --data-only
    DB-->>GH: roles.sql, schema.sql, data.sql
    GH->>ST: backup-storage.ts lista e baixa o bucket attachments
    ST-->>GH: arquivos
    GH->>DB: contagens por tabela e soma de amount_cents
    GH->>GH: manifest.json
    GH->>GH: tar + zstd + age (chave pública)
    GH->>BR: cria release daily-AAAA-MM-DD com o .age
    opt dia 1 do mês
        GH->>BR: cria release monthly-AAAA-MM
    end
    GH->>BR: apaga daily-* com mais de 30 dias
    Note over GH: falha em qualquer passo → e-mail do GitHub
```

## `backup-restore-test.yml` — mensal

```mermaid
sequenceDiagram
    autonumber
    participant GH as GitHub Actions
    participant BR as financeiro-backups (releases)
    participant L as Supabase local (no runner)

    GH->>BR: baixa a release mais recente
    GH->>GH: age -d (chave privada em secret)
    GH->>L: supabase start
    GH->>L: psql roles.sql + schema.sql
    GH->>L: SET session_replication_role = replica
    GH->>L: psql data.sql
    GH->>L: contagens e somas
    L-->>GH: números
    alt batem com o manifest.json
        GH->>GH: sucesso
    else divergem
        GH->>GH: falha → e-mail do GitHub
    end
```
