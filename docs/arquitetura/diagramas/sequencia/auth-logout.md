# UC-03 — Sair

Rota pública: `POST /api/auth/logout` (`@Public()` + `ClientHeaderGuard`), porque o access token pode já ter expirado. O refresh token vem no cookie `HttpOnly`.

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
    W->>C: POST /api/auth/logout (cookie refresh_token + X-Requested-With)
    C->>C: RefreshTokenCookie.read(req)
    C->>S: logout(refreshToken)
    S->>TH: hash(refreshToken)
    TH-->>S: sha256
    S->>R: revokeRefreshTokenByHash(sha256)
    R->>DB: update refresh_tokens set revoked_at = now where hashed_token and revoked_at is null
    S-->>C: void
    C->>C: RefreshTokenCookie.clear(res)
    C-->>W: 204 + Set-Cookie expirado
    W->>W: limpa o SessionStore e os stores
    W-->>U: vai para o login
```

A resposta é sempre `204`, mesmo sem cookie ou com token inexistente, para não revelar nada. O access token continua válido até expirar, por isso a duração dele é curta.
