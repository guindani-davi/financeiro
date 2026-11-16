# UC-02 — Renovar sessão

Rota pública: `POST /api/auth/refresh` (`@Public()`). Chamada pelo frontend quando o access token expira (resposta `401`).

```mermaid
sequenceDiagram
    autonumber
    participant W as Frontend
    participant C as AuthController
    participant S as AuthService
    participant TH as ITokenHasher
    participant R as IAuthRepository
    participant US as IUsersService
    participant J as JwtService
    participant DB as Supabase

    W->>C: POST /api/auth/refresh { refreshToken }
    C->>S: refresh(body)
    S->>TH: hash(refreshToken)
    TH-->>S: sha256
    S->>R: getActiveRefreshTokenByHash(sha256)
    R->>DB: select refresh_tokens where hashed_token, revoked_at is null, expires_at > now
    DB-->>R: row | vazio
    R-->>S: RefreshToken | null
    alt não encontrado, revogado ou expirado
        S-->>W: 401 INVALID_REFRESH_TOKEN
        W->>W: limpa tokens e vai para o login
    else válido
        S->>R: revokeRefreshToken(id)
        R->>DB: update revoked_at = now
        S->>US: getSafeById(userId)
        Note over S,US: falha se o usuário foi arquivado
        S->>J: signAsync({ sub: userId })
        J-->>S: novo accessToken
        S->>TH: generate() + hash()
        S->>R: storeRefreshToken(userId, novoHash, expiresAt)
        R->>DB: insert refresh_tokens
        S-->>C: TokensResponse
        C-->>W: 200 { data: { accessToken, refreshToken } }
        W->>W: repete a requisição original
    end
```

**Rotação:** cada refresh token só pode ser usado uma vez. Um token roubado e reutilizado depois de usado é rejeitado.
