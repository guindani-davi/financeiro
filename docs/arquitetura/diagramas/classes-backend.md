# Diagramas de classes — back-end

> Vigente · 2026-11-16 · atualizado em 2026-12-01 · Convenções em [02-backend.md](../02-backend.md).
> Notação: `<<abstract>>` = contrato (token de DI) · `*` após o método = abstrato · `<|--` = herança · `..>` = dependência · `-->` = associação.

## 1. Padrão de um módulo de domínio

Exemplo com o módulo `accounts`. **Todo módulo segue esta forma**: o Nest injeta o contrato e o módulo registra `provide: IAccountsService, useClass: AccountsService`.

```mermaid
classDiagram
    direction LR

    class IAccountsController {
        <<abstract>>
        #IAccountsService accountsService
        +create(body, user)* Promise~Account~
        +getById(params, user)* Promise~Account~
        +list(query, user)* Promise~PaginatedResponse~
        +archive(params, user)* Promise~void~
    }
    class AccountsController

    class IAccountsService {
        <<abstract>>
        #IAccountsRepository accountsRepository
        +create(body, ctx)* Promise~Account~
        +getById(params, ctx)* Promise~Account~
        +list(query, ctx)* Promise~PaginatedResponse~
        +archive(params, ctx)* Promise~void~
    }
    class AccountsService

    class IAccountsRepository {
        <<abstract>>
        #IDatabaseClient databaseClient
        #IClock clock
        #IIdGenerator idGenerator
        #AccountMapper mapper
        +create(data, ctx)* Promise~Account~
        +getById(id)* Promise~Account | null~
        +list(filter)* Promise~Account[]~
        +archive(id, ctx)* Promise~void~
    }
    class AccountsRepository

    class AccountMapper {
        +toModel(row) Account
        +toInsert(data, audit) AccountInsert
    }

    class Account {
        <<shared model>>
        +string id
        +string ownerId
        +AccountType type
        +string nickname
        +Money openingBalance
        +Date|null archivedAt
    }

    class CreateBodyDTO {
        <<DTO class-validator>>
    }

    IAccountsController <|-- AccountsController
    IAccountsService <|-- AccountsService
    IAccountsRepository <|-- AccountsRepository

    AccountsController ..> IAccountsService : injeta
    AccountsController ..> CreateBodyDTO : recebe
    AccountsService ..> IAccountsRepository : injeta
    AccountsRepository ..> AccountMapper : usa
    AccountsRepository ..> Account : devolve
    AccountsService ..> EntityNotFoundException : lança
```

## 2. Infraestrutura comum

```mermaid
classDiagram
    direction TB

    class DomainException {
        <<abstract>>
        +DomainExceptionCode code
        +string messageKey
        +Record messageArgs
        +string[] details
    }
    class EntityNotFoundException
    class EntityAlreadyExistsException
    class DatabaseException
    class InvalidCredentialsException
    class InvalidRefreshTokenException
    class InvalidPasswordResetTokenException
    class ConcurrentModificationException

    DomainException <|-- EntityNotFoundException
    DomainException <|-- EntityAlreadyExistsException
    DomainException <|-- DatabaseException
    DomainException <|-- InvalidCredentialsException
    DomainException <|-- InvalidRefreshTokenException
    DomainException <|-- InvalidPasswordResetTokenException
    DomainException <|-- ConcurrentModificationException

    class AllExceptionsFilter {
        -Map DOMAIN_CODE_TO_STATUS
        +catch(exception, host) void
        -translate(key, args) string
    }
    AllExceptionsFilter ..> DomainException : trata
    AllExceptionsFilter ..> ApiErrorResponse : produz

    class ResponseInterceptor~T~ {
        +intercept(context, next) Observable
    }
    class LoggingInterceptor {
        +intercept(context, next) Observable
    }
    class ApiResponse~T~ {
        +T data
        +string timestamp
        +success(data)$ ApiResponse
    }
    class ApiErrorResponse {
        +string error
        +string message
        +string[] details
        +string timestamp
        +create(error, message, details)$ ApiErrorResponse
    }
    class PaginatedResponse~T~ {
        +T[] items
        +number total
        +number page
        +number limit
        +number totalPages
    }
    ResponseInterceptor ..> ApiResponse : embrulha

    class IDatabaseClient {
        <<abstract>>
        SupabaseClient~Database~
    }
    class DatabaseClient
    IDatabaseClient <|-- DatabaseClient

    class IClock {
        <<abstract>>
        +now()* Date
        +nowIso()* string
    }
    class SystemClock
    IClock <|-- SystemClock

    class IIdGenerator {
        <<abstract>>
        +generate()* string
    }
    class UuidV7Generator
    IIdGenerator <|-- UuidV7Generator

    class IStorageService {
        <<abstract>>
        +upload(path, file)* Promise~void~
        +createSignedUrl(path, ttl)* Promise~string~
    }
    class SupabaseStorageService
    IStorageService <|-- SupabaseStorageService

    class IEmailService {
        <<abstract>>
        +sendPasswordReset(to, token)* Promise~void~
        +sendNotification(to, notification)* Promise~void~
    }
    class MailgunEmailService
    class ResendEmailService
    class DisabledEmailService
    class LogEmailService
    IEmailService <|-- MailgunEmailService
    IEmailService <|-- ResendEmailService
    IEmailService <|-- DisabledEmailService
    IEmailService <|-- LogEmailService
```

## 3. Autenticação e usuários

```mermaid
classDiagram
    direction LR

    class JwtGuard {
        +canActivate(context) Promise~boolean~
        -extractToken(request) string
    }
    class CronSecretGuard {
        +canActivate(context) boolean
    }
    class RequestContext {
        +string userId
    }
    class ClientHeaderGuard {
        +canActivate(context) boolean
    }
    class RefreshTokenCookie {
        +read(request) string|null
        +set(response, token, expiresAt) void
        +clear(response) void
    }
    class IssuedSession {
        +string accessToken
        +string refreshToken
        +Date refreshExpiresAt
        +SafeUser user
    }
    class AuthController
    AuthController ..> IAuthService
    AuthController ..> RefreshTokenCookie
    AuthController ..> ClientHeaderGuard
    IAuthService ..> IssuedSession : devolve

    class IAuthService {
        <<abstract>>
        +login(body, ip)* Promise~IssuedSession~
        +refresh(refreshToken)* Promise~IssuedSession~
        +logout(refreshToken)* Promise~void~
        +startPasswordReset(body)* Promise~void~
        +completePasswordReset(body)* Promise~void~
    }
    class AuthService {
        -issueSession(userId) Promise~IssuedSession~
    }
    IAuthService <|-- AuthService

    class IAuthRepository {
        <<abstract>>
        +storeRefreshToken(token)* Promise~void~
        +getRefreshTokenByHash(hash)* Promise~RefreshToken | null~
        +revokeRefreshTokenIfActive(token)* Promise~boolean~
        +revokeRefreshTokenByHash(hash)* Promise~void~
        +revokeAllRefreshTokens(userId)* Promise~void~
        +storePasswordResetToken(token)* Promise~void~
        +invalidatePasswordResetTokens(userId)* Promise~void~
        +getActivePasswordResetTokenByHash(hash)* Promise~PasswordResetToken | null~
        +completePasswordReset(token, hashedPassword)* Promise~void~
    }
    class AuthRepository
    IAuthRepository <|-- AuthRepository

    class IUsersService {
        <<abstract>>
        +getSafeById(id)* Promise~SafeUser~
        +findActiveById(id)* Promise~User | null~
        +findActiveByEmail(email)* Promise~User | null~
        +create(input, actorId)* Promise~SafeUser~
    }
    class UsersService
    IUsersService <|-- UsersService

    class IPasswordHasher {
        <<abstract>>
        +hash(password)* Promise~string~
        +compare(password, hash)* Promise~boolean~
        +simulateCompare(password)* Promise~void~
    }
    class BcryptPepperPasswordHasher
    IPasswordHasher <|-- BcryptPepperPasswordHasher

    class ITokenHasher {
        <<abstract>>
        +generate()* string
        +hash(token)* string
    }
    class Sha256TokenHasher
    ITokenHasher <|-- Sha256TokenHasher

    class LoginAttemptLimiter {
        <<policy>>
        +WINDOW_MINUTES$ 15
        +MAX_FAILURES_PER_EMAIL$ 5
        +MAX_FAILURES_PER_IP$ 20
        +assertAllowed(email, ip) Promise~void~
        +registerFailure(email, ip, userId) Promise~void~
        +registerSuccess(email, ip, userId) Promise~void~
    }
    class ILoginAttemptsRepository {
        <<abstract>>
        +record(attempt)* Promise~void~
        +countEmailFailuresSince(email, since)* Promise~number~
        +countIpFailuresSince(ip, since)* Promise~number~
    }
    class LoginAttemptsRepository
    ILoginAttemptsRepository <|-- LoginAttemptsRepository
    LoginAttemptLimiter ..> ILoginAttemptsRepository

    AuthService ..> IAuthRepository
    AuthService ..> IUsersService
    AuthService ..> IPasswordHasher
    AuthService ..> ITokenHasher
    AuthService ..> LoginAttemptLimiter
    AuthService ..> IEmailService
    AuthService ..> JwtService
    UsersService ..> IPasswordHasher
    JwtGuard ..> RequestContext : cria
```

## 4. Value objects (`@financeiro/shared`)

```mermaid
classDiagram
    class Money {
        <<value object>>
        -number cents
        +fromCents(cents)$ Money
        +zero()$ Money
        +add(other) Money
        +subtract(other) Money
        +multiply(factor) Money
        +splitEvenly(parts) Money[]
        +isNegative() boolean
        +equals(other) boolean
        +toCents() number
        +format() string
    }

    class ReferenceMonth {
        <<value object>>
        -number year
        -number month
        +of(year, month)$ ReferenceMonth
        +fromDate(date)$ ReferenceMonth
        +next() ReferenceMonth
        +previous() ReferenceMonth
        +toDate() string
        +equals(other) boolean
    }
```

## 5. Transações (fase 1)

Os demais módulos da fase 1 (`institutions`, `accounts`, `categories`, `transfers`, `attachments`, `dashboard`) seguem o padrão da seção 1. Aqui está o núcleo: transações, itens e as duas policies.

```mermaid
classDiagram
    direction LR

    class TransactionsController {
        +list(query, ctx) PaginatedResponse~TransactionSummary~
        +findById(id, ctx) TransactionDetail
        +create(body, ctx) TransactionDetail
        +update(id, body, ctx) TransactionDetail
        +archive(id, updatedAt, ctx) void
    }
    class ITransactionsService {
        <<abstract>>
        +list(query, ctx)*
        +findVisible(id, ctx)*
        +create(body, ctx)*
        +update(id, body, ctx)*
        +archive(id, updatedAt, ctx)*
        +assertCanEdit(id, ctx)*
    }
    class TransactionsService
    class ITransactionsRepository {
        <<abstract>>
        +list(filters, viewerId, page, limit)* Page~Transaction~
        +findById(id)* Promise~Transaction | null~
        +createWithItems(transaction, items)* Transaction
        +updateWithItems(transaction, items, expectedUpdatedAt)* Transaction
        +archive(id, expectedUpdatedAt, audit)* void
    }
    class TransactionsRepository
    class AllowancePrivacyPolicy {
        +isVisible(transaction, viewerId) boolean
        +redact(transaction, viewerId) Transaction
        +summarize(monthTotals, viewerId) MonthTotals
    }
    class TransactionWritePolicy {
        +assertCanWrite(account, type, viewerId) void
    }
    class Transaction {
        <<shared model>>
        +id
        +accountId
        +type
        +transactionDate
        +referenceMonth
        +amount Money
        +description
        +transferId
        +items TransactionItem[]
        +updatedAt
    }
    class TransactionItem {
        <<shared model>>
        +id
        +subcategoryId
        +amount Money
        +notes
    }

    TransactionsController ..> ITransactionsService
    ITransactionsService <|-- TransactionsService
    TransactionsService ..> ITransactionsRepository
    TransactionsService ..> IAccountsService
    TransactionsService ..> ICategoriesService
    TransactionsService ..> AllowancePrivacyPolicy
    TransactionsService ..> TransactionWritePolicy
    ITransactionsRepository <|-- TransactionsRepository
    TransactionsRepository ..> IDatabaseClient : rpc
    Transaction "1" *-- "0..*" TransactionItem
```

Exceções de domínio novas: `TransactionItemsSumMismatchException`, `TransactionItemsNotAllowedException`, `SubcategoryKindMismatchException`, `PrivateItemOnSharedAccountException`, `TransferLegsInvalidException` (mapeadas das chaves `P0001`), `AccountArchivedException`, `SubcategoryArchivedException`, `TransactionBeforeOpeningBalanceException`, `TransactionWriteForbiddenException` (403) e `UnsupportedAttachmentTypeException`.
