# Fluxo padrão de requisição autenticada

Base para todos os casos de uso. Os CRUDs simples seguem exatamente este fluxo e não ganham diagrama próprio.

```mermaid
sequenceDiagram
    autonumber
    actor U as Usuário
    participant W as Frontend (Angular)
    participant V as Vercel (rewrite /api)
    participant G as JwtGuard
    participant VP as ValidationPipe
    participant C as Controller
    participant S as Service
    participant Rp as Repository
    participant DB as Supabase (Postgres)
    participant I as Interceptors
    participant F as AllExceptionsFilter

    U->>W: ação na tela
    W->>V: HTTP /api/... + Authorization: Bearer <access token>
    V->>G: encaminha ao serviço backend
    alt token ausente ou inválido
        G-->>F: UnauthorizedException
        F-->>W: 401 { error, message, timestamp }
    else token válido
        G->>G: cria RequestContext (userId)
        G->>VP: segue
        alt DTO inválido
            VP-->>F: BadRequestException (detalhes)
            F-->>W: 400 VALIDATION_ERROR
        else DTO válido
            VP->>C: DTO validado + RequestContext
            C->>S: método(dto, ctx)
            S->>Rp: consulta / gravação
            Rp->>DB: supabase-js (from/rpc)
            DB-->>Rp: { data, error }
            alt error
                Rp-->>F: DatabaseException ou exceção de domínio
                F-->>W: 4xx/5xx { error, message, timestamp }
            else ok
                Rp-->>S: modelo de domínio | null
                alt null quando era obrigatório
                    S-->>F: EntityNotFoundException
                    F-->>W: 404 ENTITY_NOT_FOUND
                else
                    S->>S: regras de negócio + policies
                    S-->>C: modelo(s)
                    C-->>I: retorno
                    I-->>W: 2xx { data, timestamp } + log de duração
                end
            end
        end
    end
    W-->>U: atualiza a tela
```
