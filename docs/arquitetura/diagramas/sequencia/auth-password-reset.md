# UC-04 e UC-05 — Redefinição de senha

Rotas públicas: `POST /api/auth/password-reset/start` e `POST /api/auth/password-reset/complete`.

## UC-04 — Solicitar redefinição

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuário
    participant W as Frontend
    participant C as AuthController
    participant S as AuthService
    participant US as IUsersService
    participant TH as ITokenHasher
    participant R as IAuthRepository
    participant E as IEmailService
    participant RS as Provedor de e-mail (Resend)

    U->>W: informa o e-mail
    W->>C: POST /password-reset/start { email }
    C->>S: startPasswordReset(body)
    S->>US: findActiveByEmail(email)
    alt e-mail não cadastrado
        Note over S: não faz nada, mas responde igual
    else cadastrado
        S->>TH: generate()
        TH-->>S: token (aleatório)
        S->>TH: hash(token)
        S->>R: replacePasswordResetToken(userId, sha256, agora + 1h, limites)
        Note over S,R: start_password_reset (atômica): até 3 pedidos por hora e 5 por dia<br/>por usuário; invalida os anteriores e grava o novo
        alt acima do limite
            Note over S: não grava nem envia nada, mas responde igual
        else dentro do limite
            S->>E: sendPasswordReset(email, token)
            E->>RS: envia e-mail com link APP_URL/reset-password#token=...
        end
    end
    S-->>C: void
    C-->>W: 204 (sempre)
    W-->>U: "Se o e-mail existir, você receberá um link"
```

## UC-05 — Redefinir senha

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuário
    participant W as Frontend
    participant C as AuthController
    participant S as AuthService
    participant TH as ITokenHasher
    participant R as IAuthRepository
    participant PH as IPasswordHasher
    participant DB as Supabase

    U->>W: abre o link e informa a nova senha
    W->>C: POST /password-reset/complete { token, newPassword }
    C->>S: completePasswordReset(body)
    S->>TH: hash(token)
    S->>R: getActivePasswordResetTokenByHash(sha256)
    alt inválido, usado ou expirado
        S-->>W: 400 INVALID_PASSWORD_RESET_TOKEN
    else válido
        S->>PH: hash(newPassword)
        S->>R: completePasswordReset(token, newHash)
        R->>DB: rpc complete_password_reset(userId, tokenId, newHash, now)
        Note over S,DB: numa única transação SQL: troca a senha,<br/>marca o token como usado e revoga todos os refresh tokens
        S-->>C: void
        C-->>W: 204
        W-->>U: "Senha alterada. Entre novamente."
    end
```

**Por que uma função SQL:** as três escritas (senha, token e sessões) precisam acontecer juntas. No `base-saas` elas eram três chamadas independentes, e uma falha no meio deixava o estado inconsistente.
