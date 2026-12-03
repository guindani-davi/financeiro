# UC-02 — Renovar sessão

Rota pública: `POST /api/auth/refresh` (`@Public()` + `ClientHeaderGuard`). Chamada pelo frontend quando o access token expira (resposta `401`) e ao abrir o app. O refresh token vem no cookie `HttpOnly`, nunca no corpo. Lado do front: [renovação de sessão no front](front-renovar-sessao.md).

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

    W->>C: POST /api/auth/refresh (cookie refresh_token + X-Requested-With)
    C->>C: ClientHeaderGuard confere o cabeçalho (CSRF)
    C->>C: RefreshTokenCookie.read(req)
    C->>S: refresh(refreshToken)
    S->>TH: hash(refreshToken)
    TH-->>S: sha256
    S->>R: getRefreshTokenByHash(sha256)
    R->>DB: select refresh_tokens where hashed_token (qualquer estado)
    R-->>S: RefreshToken | null
    alt não encontrado ou expirado
        S-->>C: InvalidRefreshTokenException
    else encontrado (ativo ou já trocado)
        S->>US: findActiveById(userId)
        Note over S,US: arquivado → revoga o token e InvalidRefreshTokenException
        S->>TH: generate() + hash()
        S->>R: issueRefreshToken(novo hash, expiresAt, rotateFrom = token)
        R->>DB: issue_refresh_token: trava o usuário, revoga o apresentado (guardando o substituto) e grava o novo numa transação
        Note over R,DB: já trocado há até 60 s e com o substituto nunca usado = resposta perdida:<br/>troca o substituto. Fora disso = reuso (sinal de roubo)
        Note over R,DB: a mesma trava da redefinição de senha: as duas nunca se intercalam
        alt outra requisição usou antes ('reused')
            S->>R: revokeAllRefreshTokens(userId)
            S-->>C: InvalidRefreshTokenException
        else 'issued'
            S->>J: signAsync({ sub: userId })
            S-->>C: IssuedSession
            C->>C: RefreshTokenCookie.set(res, novo refreshToken, expiresAt)
            C-->>W: 200 { data: { accessToken, accessTokenExpiresAt, user } } + Set-Cookie
            W->>W: repete a requisição original
        end
    end
    opt InvalidRefreshTokenException
        C->>C: RefreshTokenCookie.clear(res)
        C-->>W: 401 INVALID_REFRESH_TOKEN
        W->>W: limpa a sessão e vai para o login
    end
```

**Rotação:** cada refresh token só pode ser usado uma vez. A revogação é condicional (`where revoked_at is null`), então duas requisições simultâneas com o mesmo token não conseguem as duas renovar.

**Reuso:** se chega um token que já foi usado, isso indica roubo: **todas** as sessões do usuário são revogadas. Para que duas abas do próprio usuário não disparem isso por engano, o front serializa a renovação entre abas com a Web Locks API.
