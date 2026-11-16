# Diagramas de sequência

Um diagrama por funcionalidade (caso de uso com fluxo não trivial). Os IDs vêm do [catálogo de casos de uso](../casos-de-uso.md#catálogo). Os diagramas de cada fase são feitos no início dela.

| Diagrama | Casos de uso | Fase |
|---|---|---|
| [Fluxo padrão de requisição](requisicao-padrao.md) | todos (base para CRUDs) | 0 |
| [Entrar](auth-login.md) | UC-01 | 0 |
| [Renovar sessão](auth-refresh.md) | UC-02 | 0 |
| [Renovar sessão no front (401 → refresh → repete)](front-renovar-sessao.md) | UC-02 | 0 |
| [Sair](auth-logout.md) | UC-03 | 0 |
| [Redefinição de senha](auth-password-reset.md) | UC-04, UC-05 | 0 |
| [Backup e teste de restauração](job-backup.md) | — (GitHub Actions) | 0 |
