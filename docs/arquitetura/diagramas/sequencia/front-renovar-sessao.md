# UC-02 no front — Renovação de sessão transparente

Complementa o [UC-02 no back-end](auth-refresh.md). Mostra como o front renova o access token quando ele expira, sem o usuário perceber, e garante **uma única renovação** mesmo com várias chamadas falhando ao mesmo tempo. O refresh token fica em cookie `HttpOnly` ([03 — Front-end, 6.3](../../03-frontend.md#63-onde-ficam-os-tokens-decidido-em-2026-11-16)).

```mermaid
sequenceDiagram
    autonumber
    participant P as Página / Store
    participant AI as authInterceptor
    participant SS as SessionStore
    participant TR as TokenRefresher
    participant API as API Nest

    P->>AI: GET /api/transactions
    AI->>SS: token()
    AI->>API: GET + Authorization: Bearer (expirado)
    API-->>AI: 401
    AI->>TR: refresh()
    alt já existe renovação em andamento
        TR-->>AI: mesma Promise (aguarda)
    else nenhuma em andamento
        Note over TR: Web Locks (até 15 s de espera; depois renova sem a trava)
        TR->>API: POST /api/auth/refresh + X-Requested-With (cookie HttpOnly vai sozinho)
        Note over TR,API: prazo de 10 s; sem resposta, sem rede ou 5xx: repete uma vez<br/>(o back-end aceita o token antigo se a resposta anterior se perdeu)
        alt refresh válido
            API-->>TR: 200 { accessToken } + Set-Cookie (novo refresh)
            TR->>SS: start(novo token, usuário)
        else inválido ou expirado
            API-->>TR: 401
            TR->>SS: clear()
            TR-->>P: redireciona para /login
        end
    end
    TR-->>AI: true
    AI->>API: repete o GET com o novo token (uma única vez)
    API-->>AI: 200 { data }
    AI-->>P: dados
```

Se a chamada repetida também receber `401`, o interceptor não tenta de novo: limpa a sessão e manda para o login. Isso evita laço infinito.

Depois de um tempo parado, a conexão pode estar morta: sem prazo, a renovação ficava pendurada (a navegação "travava") e, como o servidor já tinha trocado o token, o cookie antigo era tratado como roubo no próximo uso. Por isso a renovação tem prazo, é repetida uma vez em falha transitória e o back-end tolera, por 60 s, a resposta perdida.
