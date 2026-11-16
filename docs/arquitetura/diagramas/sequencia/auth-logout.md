# UC-03 — Sair

Rota pública: `POST /api/auth/logout` (`@Public()`), porque o access token pode já ter expirado.

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuário
    participant W as Frontend
    participant C as AuthController
    participant S as AuthService
    participant TH as ITokenHasher
    participant R as IAuthRepository
    participant DB as Supabase

    U->>W: clica em Sair
    W->>C: POST /api/auth/logout { refreshToken }
    C->>S: logout(body)
    S->>TH: hash(refreshToken)
    TH-->>S: sha256
    S->>R: revokeRefreshTokenByHash(sha256)
    R->>DB: update refresh_tokens set revoked_at = now where hashed_token and revoked_at is null
    S-->>C: void
    C-->>W: 204
    W->>W: apaga os tokens locais
    W-->>U: vai para o login
```

A resposta é sempre `204`, mesmo para token inexistente, para não revelar nada. O access token continua válido até expirar, por isso a duração dele é curta.
