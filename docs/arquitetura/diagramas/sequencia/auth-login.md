# UC-01 — Entrar

Rota pública: `POST /api/auth/login` (`@Public()` + `ClientHeaderGuard`).

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuário
    participant W as Frontend
    participant C as AuthController
    participant S as AuthService
    participant L as LoginAttemptLimiter
    participant US as IUsersService
    participant PH as IPasswordHasher
    participant TH as ITokenHasher
    participant J as JwtService
    participant R as IAuthRepository

    U->>W: informa e-mail e senha
    W->>C: POST /api/auth/login { email, password } + X-Requested-With
    C->>S: login(body, ip)
    S->>L: assertAllowed(email, ip)
    Note over L: login_attempts: 5 falhas por e-mail ou 20 por IP em 15 min
    alt bloqueado
        L-->>W: 429 TOO_MANY_LOGIN_ATTEMPTS
    end
    S->>US: findActiveByEmail(email)
    US-->>S: User | null
    alt usuário inexistente ou arquivado
        S->>PH: simulateCompare(password)
        Note over S,PH: mesmo tempo de uma verificação real: não revela se o e-mail existe
        S->>L: registerFailure(email, ip, null)
        S-->>W: 401 INVALID_CREDENTIALS
    else usuário encontrado
        S->>PH: compare(password, hashedPassword)
        Note over PH: bcrypt sobre HMAC-SHA256(pepper, senha)
        alt senha incorreta
            S->>L: registerFailure(email, ip, userId)
            S-->>W: 401 INVALID_CREDENTIALS
        else senha correta
            S->>L: registerSuccess(email, ip, userId)
            S->>J: signAsync({ sub: userId }, 15 min)
            J-->>S: accessToken
            S->>TH: generate()
            TH-->>S: refreshToken (256 bits aleatórios)
            S->>TH: hash(refreshToken)
            S->>R: storeRefreshToken(sha256, expira em 30 dias)
            S-->>C: IssuedSession(accessToken, refreshToken, expiresAt, user)
            C->>C: RefreshTokenCookie.set(res, refreshToken, expiresAt)
            C-->>W: 200 { data: { accessToken, accessTokenExpiresAt, user } } + Set-Cookie refresh_token (HttpOnly)
            W->>W: SessionStore guarda o access token só na memória
            W-->>U: vai para o painel
        end
    end
```

**Pontos de atenção:**
- Só o **hash** do refresh token vai para o banco. O valor original só existe no cookie `HttpOnly` (`Secure`, `SameSite=Strict`, `Path=/api/auth`), que o JavaScript da página não consegue ler.
- O corpo da resposta traz só o access token, que o front guarda **na memória**.
- Toda tentativa (sucesso ou falha) fica em `login_attempts`, que serve de histórico de acessos.
