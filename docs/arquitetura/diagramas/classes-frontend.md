# Diagramas de classes — front-end

> Rascunho · 2026-11-16 · Convenções em [03-frontend.md](../03-frontend.md).
> Mesma notação do [back-end](classes-backend.md): `<<abstract>>` = contrato (token de DI) · `*` = abstrato · `<|--` = herança · `..>` = dependência.

## 1. Padrão de uma feature

Exemplo com `accounts`. **Toda feature segue esta forma.** A rota registra `{ provide: IAccountsApi, useClass: AccountsHttpApi }` e o `AccountsStore`.

```mermaid
classDiagram
    direction LR

    class AccountList {
        <<component · página>>
        #AccountsStore store
        #accounts Signal~Account[]~
        #archiveAccount(id) void
    }
    class AccountCard {
        <<component · apresentação>>
        +account InputSignal~Account~
        +archive OutputEmitterRef~string~
    }

    class AccountsStore {
        -IAccountsApi api
        -includeArchived WritableSignal~boolean~
        -accountsResource ResourceRef~Account[]~
        +accounts Signal~Account[]~
        +isLoading Signal~boolean~
        +error Signal~unknown~
        +totalBalance Signal~Money~
        +showArchived(value) void
        +create(model) Promise~void~
        +archive(id) Promise~void~
    }

    class IAccountsApi {
        <<abstract>>
        +list(filter)* Observable~Account[]~
        +getById(id)* Observable~Account~
        +create(body)* Observable~Account~
        +archive(id)* Observable~void~
    }
    class AccountsHttpApi {
        -ApiClient apiClient
        -AccountMapper mapper
    }

    class AccountMapper {
        +toModel(response) Account
        +toCreateBody(formModel) CreateBody
    }

    class ApiClient {
        <<core/http>>
    }

    class Account {
        <<shared model>>
        +string id
        +AccountType type
        +string nickname
        +Money currentBalance
        +Date|null archivedAt
    }

    class AccountFormModel {
        <<forms>>
        +string nickname
        +AccountType|null type
        +string|null institutionId
        +Money openingBalance
        +Date|null openingBalanceDate
    }

    IAccountsApi <|-- AccountsHttpApi
    AccountList ..> AccountsStore : injeta
    AccountList ..> AccountCard : usa
    AccountList ..> AccountFormModel : createAccountForm()
    AccountsStore ..> IAccountsApi : injeta
    AccountsHttpApi ..> ApiClient : injeta
    AccountsHttpApi ..> AccountMapper : usa
    AccountMapper ..> Account : cria
    AccountsStore ..> Account : expõe
```

## 2. Infraestrutura comum (`core/`)

```mermaid
classDiagram
    direction LR

    class ApiClient {
        -HttpClient http
        +get~T~(path, query) Observable~T~
        +post~T~(path, body) Observable~T~
        +patch~T~(path, body) Observable~T~
        +delete(path) Observable~void~
        -unwrap(envelope) T
    }

    class ApiError {
        +string code
        +string message
        +string[] details
        +number status
        +fromResponse(error)$ ApiError
        +isUnauthorized() boolean
        +isConflict() boolean
    }

    class SessionStore {
        -accessToken WritableSignal~string|null~
        -user WritableSignal~SafeUser|null~
        +currentUser Signal~SafeUser|null~
        +isAuthenticated Signal~boolean~
        +accessToken() string|null
        +start(tokens, user) void
        +clear() void
    }

    class TokenRefresher {
        -IAuthApi authApi
        -SessionStore session
        -inFlight Promise~boolean~|null
        +refresh() Promise~boolean~
    }

    class IAuthApi {
        <<abstract>>
        +login(body)* Observable~LoginResult~
        +refresh()* Observable~LoginResult~
        +logout()* Observable~void~
        +startPasswordReset(body)* Observable~void~
        +completePasswordReset(body)* Observable~void~
    }
    class AuthHttpApi
    IAuthApi <|-- AuthHttpApi

    class authInterceptor {
        <<HttpInterceptorFn>>
    }
    class errorInterceptor {
        <<HttpInterceptorFn>>
    }
    class authGuard {
        <<CanMatchFn>>
    }

    class AuthFacade {
        -IAuthApi authApi
        -SessionStore session
        +login(body) Promise~void~
        +logout() Promise~void~
        +startPasswordReset(body) Promise~void~
        +completePasswordReset(body) Promise~void~
    }
    AuthFacade ..> IAuthApi
    AuthFacade ..> SessionStore

    class ToastService {
        +success(message) void
        +error(message) void
    }

    AuthHttpApi ..> ApiClient
    TokenRefresher ..> IAuthApi
    TokenRefresher ..> SessionStore
    authInterceptor ..> SessionStore : lê o token
    authInterceptor ..> TokenRefresher : no 401
    errorInterceptor ..> ApiError : cria
    errorInterceptor ..> ToastService
    authGuard ..> SessionStore
```

`authInterceptor`, `errorInterceptor` e `authGuard` são funções (a forma recomendada pelo Angular). A lógica com estado fica nas classes que eles injetam (`SessionStore`, `TokenRefresher`), e é ali que estão os testes.
