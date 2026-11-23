# Modelo de dados (ER)

> Rascunho · 2026-11-16 · Convenções em [04 — Banco de dados](../04-banco-de-dados.md) · Lista completa em [especificação, 8.1](../../especificacao.md#81-tabelas-principais).
> **Omitidas em todos os diagramas:** `created_at`, `created_by`, `updated_at`, `updated_by` (existem em todas as tabelas de negócio, ver 04 §4.3).
> **Modelo completo (todas as fases).** Cada fase cria só as colunas que usa; o que a fase 1 cria está em [04, 14.3](../04-banco-de-dados.md#143-tabelas).
> Notação: `||--o{` = um para muitos · `|o--o{` = FK opcional · `PK`/`FK`/`UK` = chave primária, estrangeira, única.

## 1. Usuários e autenticação

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "tem"
    users ||--o{ password_reset_tokens : "tem"

    users {
        uuid id PK
        text name
        text email UK
        text hashed_password "omitida do audit_log"
        timestamptz archived_at
    }
    refresh_tokens {
        uuid id PK
        uuid user_id FK
        text hashed_token UK "SHA-256"
        timestamptz expires_at
        timestamptz revoked_at
    }
    password_reset_tokens {
        uuid id PK
        uuid user_id FK
        text hashed_token UK "SHA-256"
        timestamptz expires_at
        timestamptz used_at
    }
```

## 2. Contas e Open Finance

```mermaid
erDiagram
    users |o--o{ accounts : "dono (null = casal)"
    institutions ||--o{ accounts : ""
    users ||--o{ open_finance_connections : ""
    users ||--o{ provider_credentials : ""
    open_finance_connections |o--o{ accounts : "importa"
    open_finance_connections ||--o{ sync_runs : ""

    institutions {
        uuid id PK
        text name
        text provider_code
        timestamptz archived_at
    }
    accounts {
        uuid id PK
        uuid owner_id FK
        uuid institution_id FK
        account_type type "checking, credit_card, investment, benefit, financing"
        text nickname
        bigint opening_balance_cents
        date opening_balance_date
        account_source source "open_finance, manual"
        uuid connection_id FK
        text external_id
        timestamptz archived_at
    }
    open_finance_connections {
        uuid id PK
        uuid user_id FK
        text provider "pluggy"
        text external_item_id UK
        uuid institution_id FK "o conector é sempre MeuPluggy"
        connection_status status "active, error, expired"
        timestamptz consent_expires_at "1 ano"
        timestamptz last_synced_at
        text last_error
        text webhook_token
        timestamptz archived_at
    }
    provider_credentials {
        uuid id PK
        uuid user_id FK
        text provider
        text client_id
        text encrypted_client_secret "AES-256-GCM, omitida do log"
    }
    sync_runs {
        uuid id PK
        uuid connection_id FK
        timestamptz started_at
        timestamptz finished_at
        sync_status status
        jsonb counts
        text error
    }
```

## 3. Transações, categorias e terceiros

```mermaid
erDiagram
    accounts ||--o{ transactions : ""
    transactions ||--|{ transaction_items : "dividida em"
    subcategories ||--o{ transaction_items : "classifica"
    categories ||--o{ subcategories : ""
    transaction_items ||--o{ split_shares : "rateio"
    people ||--o{ split_shares : "deve"
    transactions ||--o{ refund_links : "reembolso recebido"
    split_shares |o--o{ refund_links : "quita"
    transaction_items |o--o{ refund_links : "estorno sem pessoa"
    split_shares ||--o{ refund_write_offs : "perdoa"
    transactions ||--o{ attachments : "comprovantes"
    card_bills |o--o{ transactions : "fatura"
    installment_purchases |o--o{ transactions : "parcela"
    accounts ||--o{ card_bills : ""
    accounts ||--o{ installment_purchases : ""

    categories {
        uuid id PK
        category_kind kind "expense, income"
        text name "UK(kind, lower(name)) entre ativos"
        int sort_order
        timestamptz archived_at
    }
    subcategories {
        uuid id PK
        uuid category_id FK
        text name "UK(category_id, lower(name)) entre ativos"
        boolean is_private "mesada (P2)"
        boolean is_essential "modo emergência"
        int sort_order
        timestamptz archived_at
    }
    transactions {
        uuid id PK
        uuid account_id FK
        date transaction_date
        date reference_month "dia 1"
        bigint amount_cents "negativo = saída"
        transaction_type type
        text original_description
        text description
        jsonb counterparty "Pix/TED: nome e documento"
        text provider_category "do Pluggy, imutável"
        text provider_category_id
        text operation_type "PIX, PAGAMENTO_FATURA..."
        transaction_source source
        text external_id "UK(source, external_id)"
        bank_status bank_status "pending, posted, canceled"
        review_status review_status "pending = caixa de entrada"
        uuid transfer_id "par da transferência interna"
        uuid card_bill_id FK
        uuid installment_purchase_id FK
        int installment_number
        timestamptz archived_at "excluída (G4)"
    }
    transaction_items {
        uuid id PK
        uuid transaction_id FK
        uuid subcategory_id FK
        bigint amount_cents
        text notes
    }
    people {
        uuid id PK
        text name
        text pix_key
        timestamptz archived_at
    }
    split_shares {
        uuid id PK
        uuid transaction_item_id FK
        uuid person_id FK
        bigint expected_amount_cents
    }
    refund_links {
        uuid id PK
        uuid refund_transaction_id FK
        uuid split_share_id FK "ou"
        uuid transaction_item_id FK "ou"
        bigint amount_cents
    }
    refund_write_offs {
        uuid id PK
        uuid split_share_id FK
        bigint amount_cents
        uuid target_subcategory_id FK
        text reason
    }
    attachments {
        uuid id PK
        uuid transaction_id FK
        text storage_path
        text file_name
        text mime_type
        int size_bytes
        timestamptz archived_at
    }
    card_bills {
        uuid id PK
        uuid account_id FK
        date reference_month
        date closing_date
        date due_date
        bigint total_cents
        bill_status status
    }
    installment_purchases {
        uuid id PK
        uuid account_id FK
        text description
        bigint total_cents
        int installment_count
        date purchase_date
    }
```

## 4. Planejamento: compromissos, orçamento, mesada e regras

```mermaid
erDiagram
    subcategories ||--o{ commitments : ""
    users |o--o{ commitments : "quem paga"
    accounts |o--o{ commitments : "conta padrão"
    commitments ||--|{ commitment_amounts : "valor com vigência"
    commitments ||--o{ commitment_occurrences : "por mês"
    transactions |o--o| commitment_occurrences : "pagamento"
    categories |o--o{ budget_lines : ""
    subcategories |o--o{ budget_lines : ""
    budget_lines ||--o{ budget_month_overrides : ""
    budget_months ||--o{ budget_month_overrides : "mês"
    users ||--o{ allowances : ""
    users ||--o{ allowance_allocations : ""
    reserves |o--o{ allowance_allocations : "sobra vai para"

    commitments {
        uuid id PK
        text name
        commitment_kind kind
        uuid subcategory_id FK
        text recurrence
        int due_day
        amount_type amount_type "fixed, variable"
        uuid payer_id FK
        uuid default_account_id FK
        payment_method payment_method
        boolean is_essential
        int reminder_days_before
        timestamptz archived_at
    }
    commitment_amounts {
        uuid id PK
        uuid commitment_id FK
        bigint amount_cents
        date valid_from
    }
    commitment_occurrences {
        uuid id PK
        uuid commitment_id FK
        date reference_month
        date due_date
        bigint expected_amount_cents
        occurrence_status status
        uuid transaction_id FK
    }
    budget_lines {
        uuid id PK
        uuid category_id FK "ou"
        uuid subcategory_id FK "ou"
        bigint amount_cents
        boolean is_essential
        date valid_from
    }
    budget_months {
        uuid id PK
        date reference_month UK
        budget_mode mode "normal, emergency"
    }
    budget_month_overrides {
        uuid id PK
        date reference_month
        uuid budget_line_id FK
        bigint amount_cents
    }
    allowances {
        uuid id PK
        uuid user_id FK
        allowance_kind kind "basic, extra"
        bigint amount_cents
        date valid_from
    }
    allowance_allocations {
        uuid id PK
        uuid user_id FK
        date reference_month
        bigint amount_cents
        uuid reserve_id FK
        uuid transaction_id FK
    }
    rules {
        uuid id PK
        text name
        int priority
        jsonb conditions
        jsonb actions
        boolean is_active
        timestamptz archived_at
    }
```

## 5. Patrimônio: saldos, investimentos, reservas e financiamento

```mermaid
erDiagram
    accounts ||--o{ balance_snapshots : ""
    accounts ||--o{ investment_movements : ""
    transactions |o--o| investment_movements : "origem"
    reserves ||--o{ reserve_accounts : ""
    accounts ||--o{ reserve_accounts : "compõe"
    accounts ||--|| financings : "conta do tipo financing"
    financings ||--|{ financing_installments : ""
    financings ||--o{ financing_prepayments : "amortizações"
    transactions |o--o| financing_installments : "pagamento"
    transactions |o--o| financing_prepayments : "pagamento"

    balance_snapshots {
        uuid id PK
        uuid account_id FK
        date snapshot_date "UK(account_id, snapshot_date)"
        bigint balance_cents
        snapshot_source source
    }
    investment_movements {
        uuid id PK
        uuid account_id FK
        uuid transaction_id FK
        movement_type type "deposit, withdrawal, adjustment"
        date movement_date
        bigint gross_amount_cents
        bigint income_tax_cents
        bigint iof_cents
        bigint net_amount_cents
    }
    reserves {
        uuid id PK
        text name
        text description
        bigint target_amount_cents
        date target_date
        int priority
        timestamptz archived_at
    }
    reserve_accounts {
        uuid id PK
        uuid reserve_id FK
        uuid account_id FK
        reserve_mode mode "full, percentage, fixed_amount"
        numeric parameter
        date valid_from
        date valid_until
    }
    financings {
        uuid id PK
        uuid account_id FK
        text contract_number
        bigint financed_amount_cents
        date contract_date
        text system "SAC"
        numeric annual_rate
        int term_months
        bigint opening_balance_cents
    }
    financing_installments {
        uuid id PK
        uuid financing_id FK
        int number "UK(financing_id, number)"
        date due_date
        bigint principal_cents
        bigint interest_cents
        bigint insurance_cents
        bigint fees_cents
        bigint total_cents
        installment_status status
        uuid transaction_id FK
    }
    financing_prepayments {
        uuid id PK
        uuid financing_id FK
        date prepayment_date
        bigint amount_cents
        prepayment_mode mode "reduce_term, reduce_installment"
        bigint balance_after_cents
        uuid transaction_id FK
    }
```

## 6. Sistema: notificações e auditoria

```mermaid
erDiagram
    users ||--o{ notifications : "recebe"
    users |o--o{ audit_logs : "autor"

    notifications {
        uuid id PK
        uuid user_id FK
        notification_type type
        text title
        text body
        jsonb reference
        timestamptz read_at
    }
    audit_logs {
        bigint id PK "identity, gerado pelo trigger"
        text table_name
        text record_id
        text operation "insert, update, delete"
        uuid user_id FK
        timestamptz occurred_at
        jsonb old_data
        jsonb new_data
    }
```
