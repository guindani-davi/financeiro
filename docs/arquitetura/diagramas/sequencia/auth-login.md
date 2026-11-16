# UC-01 — Entrar

Rota pública: `POST /api/auth/login` (`@Public()`).

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuário
    participant W as Frontend
    participant C as AuthController
    participant S as AuthService
    participant L as ILoginAttemptLimiter
    participant US as IUsersService
    participant PH as IPasswordHasher
    participant TH as ITokenHasher
    participant J as JwtService
    participant R as IAuthRepository
    participant DB as Supabase

    U->>W: informa e-mail e senha
    W->>C: POST /api/auth/login { email, password }
    C->>S: login(body)
    S->>L: assertAllowed(email, ip)
    alt bloqueado por excesso de tentativas
        L-->>W: 429 TOO_MANY_LOGIN_ATTEMPTS
    end
    S->>US: findByEmail(email)
    US->>DB: select users where email and archived_at is null
    DB-->>US: row | vazio
    US-->>S: User | null
    alt usuário inexistente
        S->>PH: compare(password, hash fictício)
        Note over S,PH: tempo constante: não revela se o e-mail existe
        S->>L: registerFailure(email, ip)
        S-->>W: 401 INVALID_CREDENTIALS
    else usuário encontrado
        S->>PH: compare(pepper + password, hashedPassword)
        alt senha incorreta
            S->>L: registerFailure(email, ip)
            S-->>W: 401 INVALID_CREDENTIALS
        else senha correta
            S->>L: reset(email, ip)
            S->>J: signAsync({ sub: userId })
            J-->>S: accessToken (curta duração)
            S->>TH: generate()
            TH-->>S: refreshToken (aleatório)
            S->>TH: hash(refreshToken)
            TH-->>S: sha256
            S->>R: storeRefreshToken(userId, sha256, expiresAt)
            R->>DB: insert refresh_tokens
            S-->>C: IssuedSession(accessToken, refreshToken, expiresAt)
            C->>C: RefreshTokenCookie.set(res, refreshToken, expiresAt)
            C-->>W: 200 { data: { accessToken, user } } + Set-Cookie refresh_token (HttpOnly)
            W->>W: SessionStore guarda o access token só na memória
            W-->>U: vai para o painel
        end
    end
```

**Pontos de atenção:**
- Só o **hash** do refresh token vai para o banco. O valor original só existe no cookie `HttpOnly` (`Secure`, `SameSite=Strict`, `Path=/api/auth`), que o JavaScript da página não consegue ler.
- O corpo da resposta traz só o access token, que o front guarda **na memória**.
- O registro do login (sucesso ou falha) entra no log de auditoria.
