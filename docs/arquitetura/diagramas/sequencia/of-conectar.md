# Conectar conta via Open Finance (UC-20)

Cada usuário cadastra as próprias credenciais do Pluggy e as próprias conexões (G8). O navegador só fala com a API; só o back-end fala com o Pluggy.

## Credenciais

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuário
    participant W as Frontend (Configurações › Open Finance)
    participant C as OpenFinanceController
    participant S as OpenFinanceService
    participant PG as PluggyClient
    participant CR as ICipher (AES-256-GCM)
    participant Rp as CredentialsRepository
    participant DB as Postgres

    U->>W: Client ID e Client Secret
    W->>C: PUT /api/open-finance/credentials { clientId, clientSecret }
    C->>S: saveCredentials(dto, ctx)
    S->>PG: POST https://api.pluggy.ai/auth
    alt credenciais inválidas
        PG-->>S: 401
        S-->>W: 422 PLUGGY_CREDENTIALS_INVALID
    end
    PG-->>S: apiKey (descartada)
    S->>CR: encrypt(clientSecret)
    CR-->>S: v1:iv:tag:ciphertext
    S->>Rp: upsert(user_id = ctx.userId, client_id, encrypted_client_secret)
    Rp->>DB: insert/update (o secret cifrado fica fora do audit_log)
    S-->>W: 200 { clientId, configuredAt } (o secret nunca volta)
```

## Conexão e vínculo das contas

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuário
    participant W as Frontend
    participant S as OpenFinanceService
    participant PG as PluggyClient
    participant AS as AccountsService
    participant DB as Postgres

    U->>W: itemId (do painel do Pluggy) + instituição
    W->>S: POST /api/open-finance/connections
    S->>PG: auth (credenciais do ctx.userId) + GET /items/{itemId}
    alt item não existe nessa aplicação
        PG-->>S: 404
        S-->>W: 422 PLUGGY_ITEM_NOT_FOUND
    end
    S->>DB: insert open_finance_connections (status, consent_expires_at)
    S-->>W: 201 conexão

    W->>S: GET /api/open-finance/connections/:id/provider-accounts
    S->>PG: GET /accounts?itemId=...
    S-->>W: contas do banco (tipo, final do número, saldo) + vínculo atual
    U->>W: para cada conta: vincular a uma existente, criar nova ou ignorar
    W->>S: PUT /api/open-finance/connections/:id/links [{ externalId, accountId | create }]
    S->>AS: valida dono e tipo / cria conta (saldo do banco, data de hoje)
    S->>DB: accounts.connection_id + external_id + source = open_finance
    S-->>W: 200 vínculos
```
